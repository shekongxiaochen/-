package uts.sdk.modules.utsBqgTts

import android.content.Context
import android.os.Build
import android.os.Bundle
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.speech.tts.Voice
import io.dcloud.uts.UTSAndroid
import java.util.Locale
import java.util.concurrent.ConcurrentHashMap

/**
 * Kotlin 混编：TextToSpeech 初始化与朗读，支持 onDone 回调、语速调节
 * - 优先使用 Google TTS 引擎，音质更好、无电音
 * - 固定选用中文女声（少女声），避免出现机械/电音
 * - 支持 QUEUE_ADD 预排队，减少段间停顿
 */
object BQGTtsHelper {
    private var tts: TextToSpeech? = null
    private var isInited = false
    private var pendingText: String? = null
    private var pendingUtteranceId: String? = null
    private var pendingQueueMode: Int = TextToSpeech.QUEUE_FLUSH
    private var pendingOnDone: (() -> Unit)? = null
    private var pendingOnError: (() -> Unit)? = null
    private var speechRate = 1.0f

    private val doneCallbacks = ConcurrentHashMap<String, () -> Unit>()
    private val errorCallbacks = ConcurrentHashMap<String, () -> Unit>()
    private val rangeCallbacks = ConcurrentHashMap<String, (Int, Int) -> Unit>()

    private fun runOnMain(block: () -> Unit) {
        UTSAndroid.getUniActivity()?.runOnUiThread { block() } ?: block()
    }

    private fun initTts(
        text: String,
        utteranceId: String,
        queueMode: Int,
        onDone: (() -> Unit)?,
        onError: (() -> Unit)?
    ) {
        val ctx = UTSAndroid.getAppContext() as Context
        pendingText = text
        pendingUtteranceId = utteranceId
        pendingQueueMode = queueMode
        pendingOnDone = onDone
        pendingOnError = onError
        // 仅使用 Google TTS，避免系统引擎电音/机械声；若不可用则不再朗读
        val engine = "com.google.android.tts"
        tts = TextToSpeech(ctx, { status ->
            if (status == TextToSpeech.SUCCESS) {
                onTtsReady(text, utteranceId, queueMode, onDone, onError)
            } else {
                tts?.shutdown()
                tts = null
                onError?.let { runOnMain { it() } }
            }
        }, engine)
    }

    private fun onTtsReady(
        text: String,
        utteranceId: String,
        queueMode: Int,
        onDone: (() -> Unit)?,
        onError: (() -> Unit)?
    ) {
        isInited = true
        setupListener()
        val loc = Locale.SIMPLIFIED_CHINESE
        if (tts?.isLanguageAvailable(loc) ?: -1 >= TextToSpeech.LANG_AVAILABLE) {
            tts?.language = loc
        }
        // 固定选用中文女声（少女声），避免出现机械/电音
        selectFemaleChineseVoice()
        tts?.setSpeechRate(speechRate)
        // 首次初始化时暂不使用 onRange，高亮/翻页由后续 JS 控制
        speakInternal(text, utteranceId, queueMode, onDone, onError, null)
    }

    /** 选用中文女声（少女/年轻女声），避免机械电音；按名称排序后固定选同一把声音，避免“有时声音不一样” */
    @Suppress("DEPRECATION")
    private fun selectFemaleChineseVoice() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.LOLLIPOP) return
        val voiceSet = tts?.voices ?: return
        val voices = voiceSet.toList()
        if (voices.isEmpty()) return
        // 筛选中文本地化：zh_CN、zh_CN_*、zh-TW 等
        val zhVoices = voices.filter { v ->
            val l = v.locale
            l.language == "zh" && (l.country == "CN" || l.country.isEmpty() || l.country == "TW")
        }
        val candidates = if (zhVoices.isNotEmpty()) zhVoices else voices.filter { v ->
            v.locale.toString().lowercase().startsWith("zh")
        }
        if (candidates.isEmpty()) return
        // 按名称排序，保证每次初始化都选到同一把声音，避免同设备上“有时声音不一样”
        val sorted = candidates.sortedBy { it.name.lowercase() }

        // 跨设备尽量一致：优先选 Google TTS 常见的中文声线（不同设备只要装了同一语音包，就能命中同一 voiceName）
        // 命中顺序：更自然的中文普通话声线优先；若设备没有该声线，则自动回退到其它中文女声/中文声线
        val preferredNameKeywords = listOf(
            // Google TTS 常见中文普通话 voiceName 片段（不同 ROM/语音包可能略有差异）
            "cmn-cn-x-ccf",
            "cmn-cn-x-ccc",
            "cmn-cn-x-sfg",
            "cmn-cn-x-cce",
            "cmn-cn-x-ccd"
        )
        val preferred = preferredNameKeywords
            .asSequence()
            .mapNotNull { kw -> sorted.firstOrNull { it.name.lowercase().contains(kw) } }
            .firstOrNull()

        // 其次优先女声：Google TTS 常用 female、-cf、x-cfd；部分引擎用 f、woman 等
        val female = sorted.filter { v ->
            val n = v.name.lowercase()
            n.contains("female") || n.contains("-cf") || n.contains("x-cfd") ||
                n.contains("_f_") || n.contains("-f-") || n.contains("woman") || n.contains("girl")
        }

        val chosen = preferred ?: female.firstOrNull() ?: sorted.firstOrNull()
        chosen?.let { tts?.voice = it }
    }

    private fun setupListener() {
        tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
            override fun onStart(utteranceId: String?) {}
            override fun onError(utteranceId: String?) {
                runOnMain {
                    utteranceId?.let { id ->
                        // onError 不应等同于 onDone：否则上层会误判为“段落读完”，导致跳章
                        errorCallbacks.remove(id)?.invoke()
                        doneCallbacks.remove(id)
                        rangeCallbacks.remove(id)
                    }
                }
            }
            override fun onDone(utteranceId: String?) {
                runOnMain {
                    utteranceId?.let { id ->
                        errorCallbacks.remove(id)
                        doneCallbacks.remove(id)?.invoke()
                        rangeCallbacks.remove(id)
                    }
                }
            }
            override fun onRangeStart(utteranceId: String?, start: Int, end: Int, frame: Int) {
                // API 26+ 才会回调；用于同步翻页/高亮
                runOnMain {
                    utteranceId?.let { id -> rangeCallbacks[id]?.invoke(start, end) }
                }
            }
        })
    }

    private fun speakInternal(
        text: String,
        utteranceId: String,
        queueMode: Int,
        onDone: (() -> Unit)?,
        onError: (() -> Unit)?,
        onRange: ((Int, Int) -> Unit)?
    ) {
        onDone?.let { doneCallbacks[utteranceId] = it }
        onError?.let { errorCallbacks[utteranceId] = it }
        if (onRange != null && Build.VERSION.SDK_INT >= 26) {
            rangeCallbacks[utteranceId] = onRange
        } else {
            rangeCallbacks.remove(utteranceId)
        }
        val params = Bundle().apply {
            putString(TextToSpeech.Engine.KEY_PARAM_UTTERANCE_ID, utteranceId)
        }
        tts?.speak(text, queueMode, params, utteranceId)
    }

    /** 语速补偿：显示 2.5x 时引擎实际偏慢，通过放大传入值使实际速度接近显示倍速 */
    private val SPEED_BOOST = 1.8f

    fun setSpeechRate(rate: Number) {
        var r = rate.toFloat().coerceIn(0.5f, 2.5f)
        // 对 >1 的倍速放大，弥补引擎实际达不到显示倍速的问题
        if (r > 1f) {
            r = 1f + (r - 1f) * SPEED_BOOST
            r = r.coerceIn(1f, 4f)
        }
        speechRate = r
        tts?.setSpeechRate(speechRate)
    }

    fun speak(
        text: String,
        utteranceId: String = "bqg_0",
        queueMode: Number = TextToSpeech.QUEUE_FLUSH,
        onDone: (() -> Unit)?,
        onError: (() -> Unit)?,
        onRange: ((Int, Int) -> Unit)?
    ) {
        val qm = queueMode.toInt()
        if (tts == null || !isInited) {
            initTts(text, utteranceId, qm, onDone, onError)
            return
        }
        tts?.setSpeechRate(speechRate)
        speakInternal(text, utteranceId, qm, onDone, onError, onRange)
    }

    fun stop() {
        doneCallbacks.clear()
        errorCallbacks.clear()
        rangeCallbacks.clear()
        pendingOnDone = null
        pendingOnError = null
        pendingText = null
        tts?.stop()
    }
}

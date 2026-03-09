# uts-bqg-tts

BQG 听书 Android TTS 插件，使用系统 `TextToSpeech`，支持：

- **speak(options)**：朗读一段文本，可选 `onDone` 在读完时回调（用于连续播报）
- **stop()**：停止当前朗读

## 使用

仅 Android 有效；在阅读页底部菜单会显示「听书」，从当前页读到本章末。页面隐藏或卸载时会自动停止。

## 开发说明

- 需在 **HBuilderX** 中打开项目，使用「uts 开发扩展」编译到 Android。
- 若 `UtteranceProgressListener` 继承报错，可查阅当前 UTS 文档中 Android 抽象类的写法并调整 `app-android/index.uts`。

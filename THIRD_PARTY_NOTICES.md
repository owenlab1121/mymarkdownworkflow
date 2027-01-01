# 第三方元件

以下元件不在這個 repo 裡，會在安裝或建置時下載。如果你散布打包好的 app，請一併附上它們的授權文字。

| 元件 | 版本 | 授權 | 用途 |
|---|---|---|---|
| [CodeMirror](https://codemirror.net/)（state、view、commands、autocomplete） | 見 package.json | MIT | 編輯器 |
| [js-yaml](https://github.com/nodeca/js-yaml) | 5.6.2 | MIT | 讀取筆記屬性 |
| [opencc-js](https://github.com/nk2028/opencc-js) | 1.4.2 | MIT AND Apache-2.0 | 搜尋前的繁簡轉換 |
| [onnxruntime-web](https://github.com/microsoft/onnxruntime) | 1.31.1 | MIT | 執行語意模型 |
| [Electron](https://www.electronjs.org/) | 45.8.3 | MIT，另含 Chromium 等元件的授權 | app 執行環境 |
| [bge-small-zh-v1.5](https://huggingface.co/BAAI/bge-small-zh-v1.5)（BAAI） | [Xenova](https://huggingface.co/Xenova/bge-small-zh-v1.5) 量化 ONNX 版 | 上游專案 [FlagEmbedding](https://github.com/FlagOpen/FlagEmbedding) 為 MIT | 語意模型 |
| [langchain4j-embeddings-bge-small-zh-v15-q](https://github.com/langchain4j/langchain4j/tree/main/langchain4j-embeddings-bge-small-zh-v15-q) | 1.26.0-beta36 | Apache-2.0 | 上述模型的下載來源 |

僅供開發：@electron/packager（BSD-2-Clause）、esbuild（MIT）、playwright-core（Apache-2.0）。

筆記分類方式參考 [kepano-obsidian](https://github.com/kepano/kepano-obsidian)（MIT，Copyright (c) 2023 Steph Ango），沒有複製其檔案。

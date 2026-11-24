The local sticker outline feature uses MediaPipe Tasks Vision 0.10.17 and the
Magic Touch interactive segmentation model. The model was obtained from:

https://storage.googleapis.com/mediapipe-models/interactive_segmenter/magic_touch/float32/1/magic_touch.tflite

SHA-256: e24338a717c1b7ad8d159666677ef400babb7f33b8ad60c4d96db4ecf694cd25

The WASM files are copied from @mediapipe/tasks-vision 0.10.17 (Apache-2.0).
The model and runtime are served locally; user photos are not uploaded for
segmentation.

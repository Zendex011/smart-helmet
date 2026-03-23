# Pothole Detection System

This project implements a robust pothole detection system using a YOLOv8-based ONNX model. It processes video input to detect potholes in real-time with advanced filtering and temporal consistency checks to reduce false positives.

## Features

- **Model**: Uses a trained YOLOv8 model in ONNX format for efficient inference.
- **Preprocessing**: Implements **Letterboxing** to resize input frames to 640x640 without distortion (maintaining aspect ratio with padding).
- **Post-processing**:
  - **Confidence Filtering**: Ignores low-confidence detections (< 0.35).
  - **Minimum Area Filter**: Rejects small, irrelevant detections (< 0.3% of frame area).
  - **Non-Maximum Suppression (NMS)**: Removes overlapping bounding boxes using IoU threshold (0.45).
- **Temporal Consistency**: Uses a **Rolling Buffer** (3 out of 5 frames) to confirm detections, ensuring stability and reducing flickering.

## Dependencies

Ensure you have Python installed, then install the required libraries:

```bash
pip install opencv-python numpy onnxruntime
```

## Setup

1.  Place your trained model file `best.onnx` in the project directory.
2.  Update the `VIDEO_SOURCE` path in `test.py` (or `main.py`) to point to your video file.

## Usage

Run the detection script:

```bash
python test.py
```

## How It Works

### 1. Preprocessing (Letterbox)
The input frame is resized to the model's expected input size (640x640) while maintaining its original aspect ratio. Gray padding is added to fill the remaining space. This prevents image distortion which can reduce detection accuracy.

### 2. Inference
The preprocessed image is normalized (0-255 -> 0.0-1.0) and passed to the ONNX Runtime session. The model outputs raw detection data (bounding boxes and class scores).

### 3. Post-Processing
1.  **Decoding**: The raw output is parsed to extract bounding boxes (center_x, center_y, width, height) and confidence scores.
2.  **Rescaling**: Bounding box coordinates are mapped back from the 640x640 letterboxed image to the original video frame coordinates, removing the padding offset.
3.  **NMS**: `cv2.dnn.NMSBoxes` is applied to select the best bounding box among overlapping detections.

### 4. Confirmation Logic
A buffer tracks the presence of potholes over the last 5 frames. A "POTHOLE CONFIRMED" status is triggered only if a valid detection is present in at least 3 of those frames.

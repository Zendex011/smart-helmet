import cv2
import numpy as np
import onnxruntime as ort
from collections import deque

# -----------------------------
# CONFIGURATION
# -----------------------------
MODEL_PATH = "best.onnx"
CONF_THRESH = 0.35
IOU_THRESH = 0.45
MIN_AREA_RATIO = 0.003

REQUIRED_FRAMES = 3       # detections needed
BUFFER_SIZE = 5           # total frames considered

VIDEO_SOURCE = r"C:\Users\ASUS\OneDrive\Desktop\pjt2\project\models\pot_hole detection\127993317-athlete-rotates-handlebars-bik.mp4"

# -----------------------------
# LETTERBOX FUNCTION
# -----------------------------
def letterbox(image, new_shape=(640, 640), color=(114, 114, 114)):
    h, w = image.shape[:2]
    new_h, new_w = new_shape

    # Scale ratio
    r = min(new_w / w, new_h / h)
    resized_w, resized_h = int(w * r), int(h * r)

    resized = cv2.resize(image, (resized_w, resized_h), interpolation=cv2.INTER_LINEAR)

    # Create padded image
    canvas = np.full((new_h, new_w, 3), color, dtype=np.uint8)
    dw = (new_w - resized_w) // 2
    dh = (new_h - resized_h) // 2

    canvas[dh:dh+resized_h, dw:dw+resized_w] = resized

    return canvas, r, dw, dh

# -----------------------------
# LOAD MODEL
# -----------------------------
session = ort.InferenceSession(MODEL_PATH)
input_name = session.get_inputs()[0].name
output_name = session.get_outputs()[0].name
input_shape = session.get_inputs()[0].shape

model_height = input_shape[2]
model_width = input_shape[3]

print("Model input shape:", input_shape)

# -----------------------------
# VIDEO SETUP
# -----------------------------
cap = cv2.VideoCapture(VIDEO_SOURCE)

frame_count = 0
detection_buffer = deque(maxlen=BUFFER_SIZE)

while True:
    ret, frame = cap.read()
    if not ret:
        break

    # Skip frames for smoother playback
    frame_count += 1
    if frame_count % 2 != 0:
        continue

    original_h, original_w = frame.shape[:2]
    frame_area = original_h * original_w
    min_area = frame_area * MIN_AREA_RATIO

    # -----------------------------
    # PREPROCESS (LETTERBOX)
    # -----------------------------
    img_letter, scale, pad_w, pad_h = letterbox(
        frame, (model_width, model_height)
    )

    img = img_letter.astype(np.float32) / 255.0
    img = np.transpose(img, (2, 0, 1))
    img = np.expand_dims(img, axis=0)

    # -----------------------------
    # INFERENCE
    # -----------------------------
    outputs = session.run([output_name], {input_name: img})[0]

    if frame_count == 2:
        print("Output shape:", outputs.shape)

    # Handle YOLO output format
    if len(outputs.shape) == 3:
        if outputs.shape[1] < outputs.shape[2]:
            outputs = np.transpose(outputs, (0, 2, 1))

    detections = outputs[0]

    boxes = []
    confidences = []

    # -----------------------------
    # PARSE DETECTIONS
    # -----------------------------
    for det in detections:
        x, y, w, h = det[0], det[1], det[2], det[3]
        class_scores = det[4:]
        class_id = np.argmax(class_scores)
        conf = class_scores[class_id]

        if conf < CONF_THRESH:
            continue

        # Convert back from letterbox to original image
        box_w = int(w * model_width)
        box_h = int(h * model_height)
        cx = int(x * model_width)
        cy = int(y * model_height)

        x1 = int(cx - box_w / 2)
        y1 = int(cy - box_h / 2)
        x2 = int(cx + box_w / 2)
        y2 = int(cy + box_h / 2)

        # Remove padding
        x1 = int((x1 - pad_w) / scale)
        y1 = int((y1 - pad_h) / scale)
        x2 = int((x2 - pad_w) / scale)
        y2 = int((y2 - pad_h) / scale)

        # Clamp
        x1 = max(0, x1)
        y1 = max(0, y1)
        x2 = min(original_w, x2)
        y2 = min(original_h, y2)

        area = (x2 - x1) * (y2 - y1)
        if area < min_area:
            continue

        boxes.append([x1, y1, x2 - x1, y2 - y1])
        confidences.append(float(conf))

    # -----------------------------
    # APPLY NMS
    # -----------------------------
    indices = cv2.dnn.NMSBoxes(
        boxes, confidences,
        CONF_THRESH, IOU_THRESH
    )

    valid_detection = False
    confirmed_boxes = []

    if len(indices) > 0:
        valid_detection = True
        for i in indices.flatten():
            confirmed_boxes.append((boxes[i], confidences[i]))

    # -----------------------------
    # ROBUST CONFIRMATION BUFFER
    # -----------------------------
    detection_buffer.append(1 if valid_detection else 0)

    confirmed = sum(detection_buffer) >= REQUIRED_FRAMES

    # -----------------------------
    # DRAW RAW DETECTIONS (YELLOW)
    # -----------------------------
    for box, conf in zip(boxes, confidences):
        x, y, w, h = box
        cv2.rectangle(frame, (x, y), (x+w, y+h), (0, 255, 255), 2)
        cv2.putText(frame, f"{conf:.2f}",
                    (x, y - 5),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.5, (0, 255, 255), 1)

    # -----------------------------
    # DRAW CONFIRMED (RED)
    # -----------------------------
    if confirmed:
        for box, conf in confirmed_boxes:
            x, y, w, h = box
            cv2.rectangle(frame, (x, y), (x+w, y+h), (0, 0, 255), 3)
            cv2.putText(frame, f"POTHOLE {conf:.2f}",
                        (x, y - 10),
                        cv2.FONT_HERSHEY_SIMPLEX,
                        0.7, (0, 0, 255), 2)

        cv2.putText(frame, "POTHOLE CONFIRMED",
                    (50, 50),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    1, (0, 0, 255), 3)

    # -----------------------------
    # DISPLAY
    # -----------------------------
    cv2.imshow("Pothole Detection", frame)

    if cv2.waitKey(1) & 0xFF == 27:
        break

cap.release()
cv2.destroyAllWindows()

# voice_main.py
# Wake word + command recognition using only Vosk
# No external wake word engines

import sounddevice as sd
import queue
import json
from vosk import Model, KaldiRecognizer
from command_handler import handle_command

MODEL_PATH = "vosk-model-small-en-us-0.15"

q = queue.Queue()

def audio_callback(indata, frames, time, status):
    q.put(bytes(indata))


def listen_for_wake_word():
    print("System in low-power mode. Say 'helmet'...")

    model = Model(MODEL_PATH)

    # Grammar limits recognition to just the wake word
    wake_grammar = json.dumps(["helmet"])
    recognizer = KaldiRecognizer(model, 16000, wake_grammar)

    with sd.RawInputStream(
        samplerate=16000,
        blocksize=8000,
        dtype="int16",
        channels=1,
        callback=audio_callback
    ):
        while True:
            data = q.get()
            if recognizer.AcceptWaveform(data):
                result = json.loads(recognizer.Result())
                text = result.get("text", "")

                if "helmet" in text:
                    print("Wake word detected!")
                    return


def listen_for_command():
    print("Listening for command...")

    model = Model(MODEL_PATH)
    recognizer = KaldiRecognizer(model, 16000)

    with sd.RawInputStream(
        samplerate=16000,
        blocksize=8000,
        dtype="int16",
        channels=1,
        callback=audio_callback
    ):
        while True:
            data = q.get()
            if recognizer.AcceptWaveform(data):
                result = json.loads(recognizer.Result())
                text = result.get("text", "")

                if text:
                    print("[HEARD]", text)
                    handle_command(text)
                    break


def main():
    print("Voice system started.")

    while True:
        listen_for_wake_word()
        listen_for_command()
        print("Returning to wake mode...\n")


if __name__ == "__main__":
    main()

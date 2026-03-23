# command_handler.py
# Handles command-to-action mapping
# Will later connect to crash and SOS modules

def handle_command(text):
    text = text.lower()

    if "cancel alert" in text:
        cancel_alert()

    elif "call emergency" in text:
        trigger_sos()

    elif "battery status" in text:
        battery_status()

    elif "where am i" in text:
        location_status()

    else:
        print("Unknown command")


def cancel_alert():
    print("[ACTION] Emergency cancelled")


def trigger_sos():
    print("[ACTION] SOS triggered")


def battery_status():
    print("[ACTION] Battery is at 80 percent")


def location_status():
    print("[ACTION] You are at current GPS location")

import requests
import json
import os
from dotenv import load_dotenv
from pathlib import Path

load_dotenv()

ACCESS_TOKEN = os.getenv("TWITCH_OAUTH_TOKEN")
CLIENT_ID = os.getenv("TWITCH_CLIENT_ID")
channels_str = os.getenv("TWITCH_CHANNELS", "")

# Remove "oauth:" prefix if present (needed for IRC but not for API)
if ACCESS_TOKEN and ACCESS_TOKEN.startswith("oauth:"):
    ACCESS_TOKEN = ACCESS_TOKEN[6:]  # Remove "oauth:" prefix

# Get the emotes directory path (backend/emotes/)
EMOTES_DIR = Path(__file__).parent.parent / "emotes"
EMOTES_DIR.mkdir(exist_ok=True)

username = [
    str(channel).strip() for channel in channels_str.split(",") if channel.strip()
]


def get_broadcaster_id(username):
    url = "https://api.twitch.tv/helix/users"
    headers = {
        "Client-ID": str(CLIENT_ID),
        "Authorization": f"Bearer {ACCESS_TOKEN}",
    }
    params = {"login": username}

    resp = requests.get(url, headers=headers, params=params)
    
    if resp.status_code == 401:
        error_data = resp.json() if resp.content else {}
        error_msg = error_data.get("message", "Unauthorized")
        raise ValueError(
            f"Authentication failed (401): {error_msg}\n"
            f"Please check:\n"
            f"1. Your OAuth token is valid and not expired\n"
            f"2. Your token has the required scopes\n"
            f"3. Your CLIENT_ID is correct"
        )
    
    resp.raise_for_status()

    data = resp.json()["data"]
    if not data:
        raise ValueError(f"User '{username}' not found")

    return data[0]["id"]


def get_channel_emotes(broadcaster_id):
    url = "https://api.twitch.tv/helix/chat/emotes"
    headers = {
        "Client-ID": str(CLIENT_ID),
        "Authorization": f"Bearer {ACCESS_TOKEN}",
    }
    params = {"broadcaster_id": broadcaster_id}

    resp = requests.get(url, headers=headers, params=params)
    
    if resp.status_code == 401:
        error_data = resp.json() if resp.content else {}
        error_msg = error_data.get("message", "Unauthorized")
        raise ValueError(
            f"Authentication failed (401): {error_msg}\n"
            f"Please check your OAuth token and CLIENT_ID"
        )
    
    resp.raise_for_status()

    return resp.json()


def get_global_emotes():
    """Get global Twitch emotes"""
    url = "https://api.twitch.tv/helix/chat/emotes/global"
    headers = {
        "Client-ID": str(CLIENT_ID),
        "Authorization": f"Bearer {ACCESS_TOKEN}",
    }

    resp = requests.get(url, headers=headers)
    
    if resp.status_code == 401:
        error_data = resp.json() if resp.content else {}
        error_msg = error_data.get("message", "Unauthorized")
        raise ValueError(
            f"Authentication failed (401): {error_msg}\n"
            f"Please check your OAuth token and CLIENT_ID"
        )
    
    resp.raise_for_status()

    return resp.json()


if __name__ == "__main__":
    if not ACCESS_TOKEN or not CLIENT_ID:
        print("Error: TWITCH_OAUTH_TOKEN and TWITCH_CLIENT_ID must be set in .env file")
        exit(1)
    
    # Validate token format
    if not ACCESS_TOKEN or len(ACCESS_TOKEN) < 10:
        print("Error: TWITCH_OAUTH_TOKEN appears to be invalid or empty")
        exit(1)

    # Get global emotes if file doesn't exist
    global_emotes_file = EMOTES_DIR / "twitch_global_emotes.json"
    if not global_emotes_file.exists():
        print("Fetching global Twitch emotes...")
        try:
            global_emotes = get_global_emotes()
            with open(global_emotes_file, "w", encoding="utf-8") as f:
                json.dump(global_emotes, f, indent=2, ensure_ascii=False)
            print(
                f"Saved {len(global_emotes['data'])} global emotes to {global_emotes_file.name}"
            )
        except Exception as e:
            print(f"Error fetching global emotes: {e}")
    else:
        print(f"Global emotes file already exists: {global_emotes_file.name}")

    # Get channel emotes for each channel
    if not username:
        print("No channels specified in TWITCH_CHANNELS")
        exit(0)

    for user in username:
        channel_emotes_file = EMOTES_DIR / f"twitch_channel_emotes_#{user}.json"

        # Skip if file already exists
        if channel_emotes_file.exists():
            print(
                f"Channel emotes file already exists for {user}: {channel_emotes_file.name}"
            )
            continue

        print(f"Fetching emotes for channel: {user}")
        try:
            broadcaster_id = get_broadcaster_id(user)
            channel_emotes = get_channel_emotes(broadcaster_id)

            with open(channel_emotes_file, "w", encoding="utf-8") as f:
                json.dump(channel_emotes, f, indent=2, ensure_ascii=False)

            print(
                f"Saved {len(channel_emotes['data'])} channel emotes to {channel_emotes_file.name}"
            )
        except Exception as e:
            print(f"Error fetching emotes for {user}: {e}")

    print("\nEmote fetching complete!")

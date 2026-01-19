import json
import os
import re
from pathlib import Path
from typing import Set, Dict
import logging

logger = logging.getLogger(__name__)


class EmoteProcessor:
    """Process and remove Twitch emotes from messages"""
    
    def __init__(self, emotes_dir: str = None):
        """
        Initialize emote processor
        
        Args:
            emotes_dir: Path to directory containing emote JSON files
        """
        if emotes_dir is None:
            # Default to backend/emotes/ relative to this file
            emotes_dir = Path(__file__).parent.parent / "emotes"
        
        self.emotes_dir = Path(emotes_dir)
        self.emote_names: Set[str] = set()
        self.emote_data: Dict[str, Dict] = {}
        self._load_emotes()
    
    def _load_emotes(self):
        """Load all emote JSON files from the emotes directory"""
        if not self.emotes_dir.exists():
            logger.warning(f"Emotes directory not found: {self.emotes_dir}")
            return
        
        # Load global emotes
        global_emotes_file = self.emotes_dir / "twitch_global_emotes.json"
        if global_emotes_file.exists():
            self._load_emote_file(global_emotes_file, "global")
        else:
            logger.warning(f"Global emotes file not found: {global_emotes_file}")
        
        # Load channel-specific emotes
        for emote_file in self.emotes_dir.glob("twitch_channel_emotes_*.json"):
            channel_name = emote_file.stem.replace("twitch_channel_emotes_#", "")
            self._load_emote_file(emote_file, channel_name)
        
        logger.info(f"Loaded {len(self.emote_names)} unique emote names")
    
    def _load_emote_file(self, file_path: Path, source: str):
        """Load emotes from a single JSON file"""
        try:
            with open(file_path, "r", encoding="utf-8") as f:
                data = json.load(f)
            
            if "data" in data and isinstance(data["data"], list):
                for emote in data["data"]:
                    if "name" in emote:
                        emote_name = emote["name"]
                        self.emote_names.add(emote_name)
                        self.emote_data[emote_name] = {
                            "source": source,
                            "id": emote.get("id", ""),
                            "name": emote_name
                        }
            
            logger.debug(f"Loaded {len(data.get('data', []))} emotes from {source}")
        except Exception as e:
            logger.error(f"Error loading emote file {file_path}: {e}")
    
    def remove_emotes(self, text: str) -> str:
        """
        Remove all emote names from the text
        
        Args:
            text: Input text that may contain emote names
            
        Returns:
            Text with emote names removed
        """
        if not self.emote_names:
            return text
        
        # Create a regex pattern that matches emote names as whole words
        # Emotes are typically in the format :emoteName: or just emoteName
        words = text.split()
        cleaned_words = []
        
        for word in words:
            # Remove colons if present (emotes are often :emoteName:)
            clean_word = word.strip(":")
            
            # Check if it's an emote name
            if clean_word not in self.emote_names:
                cleaned_words.append(word)
            else:
                # Emote found, skip it (remove from text)
                logger.debug(f"Removed emote: {clean_word}")
        
        return " ".join(cleaned_words)
    
    def get_emote_count(self) -> int:
        """Get the total number of unique emotes loaded"""
        return len(self.emote_names)
    
    def reload_emotes(self):
        """Reload emotes from JSON files (useful if files are updated)"""
        self.emote_names.clear()
        self.emote_data.clear()
        self._load_emotes()

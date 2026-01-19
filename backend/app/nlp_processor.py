import re
from transformers import AutoTokenizer, AutoModelForSequenceClassification
import torch
from detoxify import Detoxify
from typing import Dict, Tuple
import logging
from pathlib import Path
from app.emote_processor import EmoteProcessor

logger = logging.getLogger(__name__)


# Get project root path
project_root = Path(__file__).parent.parent.parent


class NLPProcessor:
    def __init__(
        self,
        sentiment_model_path: str = None,
        emotes_dir: str = None,
    ):
        if sentiment_model_path is None:
            sentiment_model_path = str(project_root / "twitter-roberta")

        self.sentiment_model_path = sentiment_model_path
        self.sentiment_tokenizer = None
        self.sentiment_model = None
        self.detoxify_model = None
        self.device = torch.device("cuda" if torch.cuda.is_available() else "cpu")

        # Initialize emote processor
        self.emote_processor = EmoteProcessor(emotes_dir=emotes_dir)
        logger.info(f"Using device: {self.device}")
        logger.info(
            f"Loaded {self.emote_processor.get_emote_count()} emotes for preprocessing"
        )

    def load_models(self):
        """Load both sentiment and toxicity models"""
        try:
            # Load Twitter-RoBERTa sentiment model (cardiffnlp/twitter-roberta-base-sentiment-latest)
            logger.info(
                f"Loading Twitter-RoBERTa sentiment model from {self.sentiment_model_path}"
            )
            self.sentiment_tokenizer = AutoTokenizer.from_pretrained(
                self.sentiment_model_path
            )
            self.sentiment_model = AutoModelForSequenceClassification.from_pretrained(
                self.sentiment_model_path
            )
            self.sentiment_model.to(self.device)
            self.sentiment_model.eval()

            # Load Detoxify model for toxicity detection
            logger.info("Loading Detoxify model for toxicity detection")
            device_str = "cuda" if self.device.type == "cuda" else "cpu"
            self.detoxify_model = Detoxify("original", device=device_str)

            logger.info("Models loaded successfully")
        except Exception as e:
            logger.error(f"Error loading models: {e}")
            raise

    def preprocess_text(self, text: str) -> str:
        """Preprocess text: clean, remove emotes, remove @mentions, etc."""
        # Remove emotes first
        text = self.emote_processor.remove_emotes(text)

        # Remove @mentions (words starting with @)
        # This regex matches @ followed by word characters (letters, numbers, underscores)
        text = re.sub(r"@\w+", "", text)
        # This regex matches ! followed by word characters (letters, numbers, underscores)
        text = re.sub(r"!\w+", "", text)

        # Basic preprocessing
        text = text.strip()
        # Remove excessive whitespace
        text = " ".join(text.split())
        return text

    def predict_sentiment(self, text: str) -> Tuple[str, float]:
        """
        Model: cardiffnlp/twitter-roberta-base-sentiment-latest
        Labels: 0 -> Negative, 1 -> Neutral, 2 -> Positive
        Returns: (label, score)
        """
        if not self.sentiment_model or not self.sentiment_tokenizer:
            raise RuntimeError("Sentiment model not loaded")

        # Tokenize
        inputs = self.sentiment_tokenizer(
            text, return_tensors="pt", truncation=True, max_length=512, padding=True
        ).to(self.device)

        # Predict
        with torch.no_grad():
            outputs = self.sentiment_model(**inputs)
            logits = outputs.logits
            probabilities = torch.softmax(logits, dim=-1)

        # Get prediction
        predicted_id = torch.argmax(probabilities, dim=-1).item()
        score = probabilities[0][predicted_id].item()

        # Map to label (Twitter-RoBERTa label mapping)
        label_map = {0: "NEGATIVE", 1: "NEUTRAL", 2: "POSITIVE"}
        label = label_map.get(predicted_id, "NEUTRAL")

        return label, score

    def predict_toxicity(self, text: str) -> Tuple[bool, Dict[str, float]]:
        """
        Predict toxicity using Detoxify
        Returns: (is_toxic, toxicity_scores_dict)
        """
        if not self.detoxify_model:
            raise RuntimeError("Detoxify model not loaded")

        text = self.preprocess_text(text)

        # Predict using Detoxify
        results = self.detoxify_model.predict(text)

        # Convert numpy floats to Python floats for JSON serialization
        scores = {
            "toxicity": float(results["toxicity"]),
            "severe_toxicity": float(results["severe_toxicity"]),
            "obscene": float(results["obscene"]),
            "threat": float(results["threat"]),
            "insult": float(results["insult"]),
            "identity_attack": float(results["identity_attack"]),
        }

        # Consider toxic if toxicity score exceeds threshold
        is_toxic = scores["toxicity"] > 0.5

        return is_toxic, scores

    def process_message(self, text: str) -> Dict:
        """
        Process a message through both models
        Returns: Complete analysis dictionary
        """
        sentiment_label, sentiment_score = self.predict_sentiment(text)
        is_toxic, toxicity_scores = self.predict_toxicity(text)

        return {
            "sentiment_label": sentiment_label,
            "sentiment_score": sentiment_score,
            "is_toxic": is_toxic,
            "toxicity_scores": toxicity_scores,
        }

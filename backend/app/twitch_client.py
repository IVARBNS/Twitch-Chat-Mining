import asyncio
import logging
import socket
from typing import Callable, Optional, List
from datetime import datetime

logger = logging.getLogger(__name__)


class TwitchChatClient:
    def __init__(
        self,
        oauth_token: str,
        username: str,
        channels: List[str],
        message_callback: Optional[Callable] = None,
    ):
        self.oauth_token = oauth_token
        self.username = username
        self.channels = [channel.lower().replace("#", "") for channel in channels]
        self.message_callback = message_callback
        self.sock = None
        self.is_connected = False
        self._running = False
        self._receive_task = None

    def parse_privmsg(self, raw: str):
        """Parse PRIVMSG IRC message"""
        try:
            prefix, trailing = raw.split(" PRIVMSG ", 1)
            user = prefix.split("!")[0][1:]
            channel, message = trailing.split(" :", 1)
            return user, channel.replace("#", ""), message.strip()
        except ValueError:
            return None, None, None

    async def connect(self):
        """Connect to Twitch IRC using raw socket"""
        try:
            SERVER = "irc.chat.twitch.tv"
            PORT = 6667

            logger.info(f"Connecting to {SERVER}:{PORT}...")
            self.sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
            self.sock.setblocking(False)  # Set to non-blocking for async

            loop = asyncio.get_event_loop()
            await loop.sock_connect(self.sock, (SERVER, PORT))
            logger.info("Socket connected")

            # Send authentication
            await loop.sock_sendall(
                self.sock, f"PASS {self.oauth_token}\r\n".encode("utf-8")
            )
            await loop.sock_sendall(
                self.sock, f"NICK {self.username}\r\n".encode("utf-8")
            )
            logger.info("Authentication sent")

            # Join channels
            for channel in self.channels:
                channel_name = f"#{channel}" if not channel.startswith("#") else channel
                await loop.sock_sendall(
                    self.sock, f"JOIN {channel_name}\r\n".encode("utf-8")
                )
                logger.info(f"Joining channel: {channel_name}")

            self.is_connected = True
            logger.info(f"Connected to Twitch IRC as {self.username}")
            logger.info(f"Monitoring channels: {self.channels}")

            # Start message receiving loop
            self._running = True
            self._receive_task = asyncio.create_task(self._receive_messages())

        except Exception as e:
            logger.error(f"Error connecting to Twitch IRC: {e}", exc_info=True)
            self.is_connected = False
            raise

    async def _receive_messages(self):
        """Receive and process messages from IRC"""
        loop = asyncio.get_event_loop()

        while self._running:
            try:
                # Use asyncio to wait for socket data
                data = await loop.sock_recv(self.sock, 4096)
                if not data:
                    logger.warning("Received empty data, connection may be closed")
                    break

                decoded_data = data.decode("utf-8", errors="ignore")
                logger.debug(
                    f"Received IRC data: {decoded_data[:100]}..."
                )  # Log first 100 chars

                # Twitch may send multiple messages at once
                for line in decoded_data.split("\r\n"):
                    if not line.strip():
                        continue

                    logger.debug(f"Processing IRC line: {line}")

                    # Handle PING
                    if line.startswith("PING"):
                        pong_response = "PONG :tmi.twitch.tv\r\n"
                        await loop.sock_sendall(
                            self.sock, pong_response.encode("utf-8")
                        )
                        logger.debug("Sent PONG response")
                        continue

                    # Handle PRIVMSG (chat messages)
                    if "PRIVMSG" in line:
                        user, channel, message = self.parse_privmsg(line)
                        if user and channel and message:
                            # logger.info(f"Message from {user} in {channel}: {message}")

                            # Call callback if provided
                            if self.message_callback:
                                try:
                                    await self.message_callback(
                                        {
                                            "channel": channel,
                                            "username": user,
                                            "message": message,
                                            "timestamp": datetime.utcnow(),
                                        }
                                    )
                                    logger.debug(
                                        f"Message callback executed for {user}"
                                    )
                                except Exception as e:
                                    logger.error(
                                        f"Error in message callback: {e}", exc_info=True
                                    )
                        else:
                            logger.warning(f"Failed to parse PRIVMSG: {line}")

                    # Log connection confirmation
                    if "376" in line or "366" in line:  # End of MOTD or End of NAMES
                        logger.info(f"IRC connection confirmed: {line}")
                    elif ":tmi.twitch.tv" in line:
                        logger.debug(f"IRC server message: {line}")

            except asyncio.CancelledError:
                logger.info("Message receiving cancelled")
                break
            except Exception as e:
                logger.error(f"Error receiving messages: {e}", exc_info=True)
                break

        self.is_connected = False
        logger.info("Message receiving loop ended")

    async def disconnect(self):
        """Disconnect from Twitch IRC"""
        self._running = False
        if self._receive_task:
            self._receive_task.cancel()
            try:
                await self._receive_task
            except asyncio.CancelledError:
                pass
        if self.sock:
            try:
                self.sock.close()
            except:
                pass
        self.is_connected = False
        logger.info("Disconnected from Twitch IRC")

    async def join_channel(self, channel: str):
        """Join a new channel"""
        channel = channel.lower().replace("#", "")
        if channel not in self.channels:
            self.channels.append(channel)
            if self.sock and self.is_connected:
                channel_name = f"#{channel}"
                loop = asyncio.get_event_loop()
                await loop.sock_sendall(
                    self.sock, f"JOIN {channel_name}\r\n".encode("utf-8")
                )
                logger.info(f"Joined channel: {channel_name}")

    async def leave_channel(self, channel: str):
        """Leave a channel"""
        channel = channel.lower().replace("#", "")
        if channel in self.channels:
            self.channels.remove(channel)
            if self.sock and self.is_connected:
                channel_name = f"#{channel}"
                loop = asyncio.get_event_loop()
                await loop.sock_sendall(
                    self.sock, f"PART {channel_name}\r\n".encode("utf-8")
                )
                logger.info(f"Left channel: {channel_name}")

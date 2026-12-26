export const GEMINI_LIVE_MODEL = "models/gemini-live-1";
export const GEMINI_LIVE_ENDPOINT_BASE =
  "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent";

export function getGeminiLiveEndpoint() {
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return null;
  }
  return `${GEMINI_LIVE_ENDPOINT_BASE}?key=${encodeURIComponent(apiKey)}`;
}

export class GeminiLiveAPI {
  constructor(endpoint, autoSetup = true, setupConfig = null) {
    this.ws = new WebSocket(endpoint);
    this.onSetupComplete = () => {};
    this.onAudioData = () => {};
    this.onInterrupted = () => {};
    this.onTurnComplete = () => {};
    this.onError = () => {};
    this.onClose = () => {};
    this.onToolCall = () => {};
    this.pendingSetupMessage = null;
    this.autoSetup = autoSetup;
    this.setupConfig = setupConfig;

    this.setupWebSocket();
  }

  setupWebSocket() {
    this.ws.onopen = () => {
      console.log("WebSocket connection opened");
      if (this.autoSetup) {
        this.sendDefaultSetup();
      } else if (this.pendingSetupMessage) {
        this.ws.send(JSON.stringify(this.pendingSetupMessage));
        this.pendingSetupMessage = null;
      }
    };

    this.ws.onmessage = async (event) => {
      try {
        let wsResponse;
        if (event.data instanceof Blob) {
          const responseText = await event.data.text();
          wsResponse = JSON.parse(responseText);
        } else {
          wsResponse = JSON.parse(event.data);
        }

        if (wsResponse.setupComplete) {
          this.onSetupComplete();
        }

        if (wsResponse.toolCall) {
          this.onToolCall(wsResponse.toolCall);
        }

        if (wsResponse.serverContent) {
          if (wsResponse.serverContent.interrupted) {
            this.onInterrupted();
            return;
          }

          if (wsResponse.serverContent.modelTurn?.functionCalls) {
            this.onToolCall(wsResponse.serverContent.modelTurn);
          }

          const parts = wsResponse.serverContent.modelTurn?.parts || [];
          for (const part of parts) {
            if (part?.inlineData?.data) {
              this.onAudioData(part.inlineData.data);
            }
          }

          if (wsResponse.serverContent.turnComplete) {
            this.onTurnComplete();
          }
        }
      } catch (error) {
        console.error("Error parsing response:", error);
        this.onError("Error parsing response: " + (error?.message || String(error)));
      }
    };

    this.ws.onerror = (error) => {
      console.error("WebSocket Error:", error);
      this.onError("WebSocket Error: " + (error?.message || "connection error"));
    };

    this.ws.onclose = (event) => {
      console.log("Connection closed:", event.code, event.reason);
      this.onClose(event);
    };
  }

  sendMessage(message) {
    if (this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
    } else {
      console.error("WebSocket is not open. Current state:", this.ws.readyState);
      this.onError("WebSocket is not ready. Please try again.");
    }
  }

  sendSetupMessage(setupMessage) {
    if (this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(setupMessage));
    } else {
      this.pendingSetupMessage = setupMessage;
    }
  }

  sendDefaultSetup() {
    const defaultConfig = {
      model: GEMINI_LIVE_MODEL,
      generation_config: {
        response_modalities: ["AUDIO"],
        speech_config: {
          voice_config: {
            prebuilt_voice_config: {
              voice_name: "Puck",
            },
          },
        },
      },
    };

    this.sendSetupMessage({
      setup: this.setupConfig || defaultConfig,
    });
  }

  sendAudioChunk(base64Audio) {
    this.sendMessage({
      realtime_input: {
        media_chunks: [
          {
            mime_type: "audio/pcm;rate=16000",
            data: base64Audio,
          },
        ],
      },
    });
  }

  sendEndMessage() {
    this.sendMessage({
      client_content: {
        turns: [
          {
            role: "user",
            parts: [],
          },
        ],
        turn_complete: true,
      },
    });
  }

  sendToolResult(callId, result, name) {
    const responseObj =
      typeof result === "object" && result !== null ? result : { result: String(result) };

    const functionResponse = { response: responseObj };
    if (callId) functionResponse.id = callId;
    if (name) functionResponse.name = name;

    this.sendMessage({
      tool_response: {
        function_responses: [functionResponse],
      },
    });
  }

  sendTextMessage(text) {
    this.sendMessage({
      client_content: {
        turns: [
          {
            role: "user",
            parts: [{ text }],
          },
        ],
        turn_complete: true,
      },
    });
  }
}

import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';

type GenerateContentResponse = {
  candidates?: {
    finishReason?: string;
    content?: { parts?: { text?: string; thought?: boolean }[] };
  }[];
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
};

@Injectable()
export class GeminiService {
  private readonly logger = new Logger(GeminiService.name);

  get available() {
    return Boolean(this.configuration());
  }

  private configuration() {
    const key = process.env.GEMINI_API_KEY?.trim();
    const model = process.env.GEMINI_MODEL?.trim();
    if (process.env.GEMINI_PILOT_ENABLED !== 'true' || !key || !model || !/^[a-z\d]+(?:[.-][a-z\d]+)*$/i.test(model)) {
      return null;
    }
    return { key, model };
  }

  async generateText(instruction: string, input: string, accepts: (text: string) => boolean = () => true) {
    const configuration = this.configuration();
    if (!configuration) {
      throw new ServiceUnavailableException('ฟีเจอร์ AI ยังไม่เปิดใช้งาน');
    }

    const { key, model } = configuration;
    const started = performance.now();
    const signal = AbortSignal.timeout(30_000);
    let usage: GenerateContentResponse['usageMetadata'];
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          signal,
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: instruction }] },
            contents: [{ role: 'user', parts: [{ text: input }] }],
          }),
        },
      );
      if (!response.ok) throw new Error('Gemini request failed');

      const result = (await response.json()) as GenerateContentResponse;
      usage = result.usageMetadata;
      const candidate = result.candidates?.[0];
      const text = candidate?.content?.parts
        ?.flatMap((part) => !part.thought && typeof part.text === 'string' ? [part.text] : [])
        .join('').trim();
      if (candidate?.finishReason !== 'STOP' || !text || !accepts(text)) {
        throw new Error('Gemini returned unusable text');
      }

      this.logger.log(this.telemetry(model, started, 'success', usage));
      return text;
    } catch {
      this.logger.warn(this.telemetry(model, started, signal.aborted ? 'timeout' : 'error', usage));
      throw new ServiceUnavailableException(signal.aborted
        ? 'AI ใช้เวลาตอบนานเกินไป กรุณาลองใหม่อีกครั้ง'
        : 'AI ยังตอบกลับไม่ได้ กรุณาลองใหม่อีกครั้ง');
    }
  }

  private telemetry(model: string, started: number, status: string, usage?: GenerateContentResponse['usageMetadata']) {
    return {
      model,
      status,
      latencyMs: Math.round(performance.now() - started),
      inputTokens: Number.isSafeInteger(usage?.promptTokenCount) ? usage?.promptTokenCount : undefined,
      outputTokens: Number.isSafeInteger(usage?.candidatesTokenCount) ? usage?.candidatesTokenCount : undefined,
    };
  }
}

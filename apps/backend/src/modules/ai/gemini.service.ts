import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';

type GenerateContentResponse = {
  candidates?: {
    finishReason?: string;
    content?: { parts?: { text?: string; thought?: boolean }[] };
  }[];
  promptFeedback?: { blockReason?: string };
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

  async streamText(
    instruction: string,
    input: string,
    accepts: (text: string) => boolean,
    onDelta: (text: string) => void,
    disconnected: AbortSignal,
  ) {
    const configuration = this.configuration();
    if (!configuration) {
      throw new ServiceUnavailableException('ฟีเจอร์ AI ยังไม่เปิดใช้งาน');
    }

    const { key, model } = configuration;
    const started = performance.now();
    const timeout = AbortSignal.timeout(60_000);
    const signal = AbortSignal.any([timeout, disconnected]);
    let usage: GenerateContentResponse['usageMetadata'];
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse`,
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
      if (!response.ok) {
        const payload = await response.json().catch(() => null) as {
          error?: { status?: string; message?: string; details?: { reason?: string }[] };
        } | null;
        const error = payload?.error;
        const reason = Array.isArray(error?.details)
          ? error.details.find((detail) => typeof detail?.reason === 'string')?.reason
          : undefined;
        throw new Error([
          'Gemini HTTP ' + response.status,
          error?.status,
          reason,
          error?.message,
        ].filter((part) => typeof part === 'string').join(' | '));
      }
      if (!response.body) throw new Error('Gemini response has no stream body');

      let buffer = '';
      let text = '';
      let finishReason: string | undefined;
      for await (const chunk of response.body.pipeThrough(new TextDecoderStream())) {
        buffer += chunk;
        let separator = /\r?\n\r?\n/.exec(buffer);
        while (separator) {
          const payload = buffer.slice(0, separator.index).split(/\r?\n/)
            .filter((line) => line.startsWith('data:'))
            .map((line) => line.slice(5).trimStart())
            .join('\n');
          buffer = buffer.slice(separator.index + separator[0].length);
          separator = /\r?\n\r?\n/.exec(buffer);
          if (!payload) continue;

          const result = JSON.parse(payload) as GenerateContentResponse;
          usage = result.usageMetadata ?? usage;
          const candidate = result.candidates?.[0];
          finishReason = candidate?.finishReason ?? finishReason;
          if (result.promptFeedback?.blockReason) {
            throw new Error('Gemini blocked the prompt: ' + result.promptFeedback.blockReason);
          }
          if (finishReason && finishReason !== 'STOP') {
            throw new Error('Gemini did not complete: ' + finishReason);
          }

          const partText = candidate?.content?.parts
            ?.flatMap((part) => !part.thought && typeof part.text === 'string' ? [part.text] : [])
            .join('') ?? '';
          const delta = text ? partText : partText.trimStart();
          if (!delta) continue;

          text += delta;
          if (!accepts(text)) throw new Error('Gemini returned unusable text');
          onDelta(delta);
        }
      }

      signal.throwIfAborted();
      const draft = text.trimEnd();
      if (finishReason !== 'STOP' || buffer.trim() || !draft) {
        throw new Error('Gemini returned an incomplete draft (finishReason=' + (finishReason ?? 'missing')
          + ', trailingData=' + Boolean(buffer.trim()) + ', hasDraft=' + Boolean(draft) + ')');
      }

      this.logger.log(this.telemetry(model, started, 'success', usage));
      return draft;
    } catch (error) {
      const status = disconnected.aborted ? 'cancelled' : timeout.aborted ? 'timeout' : 'error';
      const message = error instanceof SyntaxError ? 'Invalid JSON in Gemini stream'
        : error instanceof Error ? error.message : 'Unknown Gemini error';
      const cause = error instanceof Error ? error.cause as { code?: unknown } | undefined : undefined;
      this.logger.warn({
        ...this.telemetry(model, started, status, usage),
        error: message.replaceAll(key, '[redacted]').replace(/\s+/g, ' ').slice(0, 500),
        ...(typeof cause?.code === 'string' && { causeCode: cause.code }),
      });
      throw new ServiceUnavailableException(timeout.aborted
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

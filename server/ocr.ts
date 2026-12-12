import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { normalizeExtractedPayload } from '../src/lib/extraction';
import type { FieldConfidence, InvoiceData } from '../src/types/invoice';

export const OCR_MODEL = 'gemini-4-hydrogen';

let cachedClient: GoogleGenAI | null = null;
let cachedApiKey: string | null = null;

export function isOcrConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
}

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('OCR service unavailable: GEMINI_API_KEY is not configured in environment.');
  }
  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    cachedApiKey = apiKey;
  }
  return cachedClient;
}

function parseJsonResponse(raw: string): Record<string, unknown> {
  let cleaned = raw.trim();
  // Strip optional markdown code fences (e.g. ```json ... ```)
  const fenceMatch = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(cleaned);
  if (fenceMatch) {
    cleaned = fenceMatch[1].trim();
  }
  try {
    return JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as Record<string, unknown>;
    }
    throw new Error('OCR response was not valid JSON.');
  }
}

function formatGeminiError(err: unknown): { message: string; retryable: boolean } {
  const rawMessage = err instanceof Error ? err.message : String(err);
  const lower = rawMessage.toLowerCase();

  if (lower.includes('api_key_invalid') || lower.includes('api key not valid') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      message: 'Gemini API key is missing or invalid. Please check GEMINI_API_KEY in Settings > Secrets.',
      retryable: false,
    };
  }
  if (lower.includes('404') || lower.includes('not_found')) {
    return {
      message: `OCR model "${OCR_MODEL}" was not found or is unavailable.`,
      retryable: false,
    };
  }
  if (
    lower.includes('429') ||
    lower.includes('resource_exhausted') ||
    lower.includes('503') ||
    lower.includes('500') ||
    lower.includes('overloaded') ||
    lower.includes('unavailable') ||
    lower.includes('timeout') ||
    lower.includes('fetch failed') ||
    lower.includes('econnreset') ||
    lower.includes('empty response') ||
    lower.includes('not valid json')
  ) {
    return { message: rawMessage, retryable: true };
  }
  return { message: rawMessage, retryable: true };
}

const EXTRACTION_SYSTEM_INSTRUCTION = `You are InvoiceIQ's precision financial document extraction engine.
Your job is to perform accurate OCR and structured data extraction on invoices, receipts, multi-page PDFs, scanned documents, and raw invoice text.

CRITICAL RULES:
1. Extract ONLY values explicitly present in the document. NEVER invent, guess, extrapolate, or fabricate missing numbers, dates, PO numbers, or line items.
2. If a field is not present or illegible, return null for that field and set its confidence score below 0.50 (or 0.0 if absent).
3. Support diverse layouts and labels (e.g., "Tax Invoice", "Invoice #", "Bill No.", "GSTIN", "CGST", "SGST", "IGST", "VAT", "Freight", "Shipping", "Discount", "Total Due").
4. Normalize dates to YYYY-MM-DD when unambiguous; otherwise keep the exact date string seen on the document and lower confidence if ambiguous.
5. Normalize currency to 3-letter ISO-4217 code (USD, INR, EUR, GBP, CAD, AUD, etc.) when clearly indicated by symbol or text; otherwise return null.
6. For Indian GST invoices, populate cgst, sgst, and igst separately, and set tax to their sum if a total tax line is present or clearly implied by the GST rows.
7. Return numeric fields as plain numbers without currency symbols or thousands separators. Return discount as a positive magnitude (e.g., if printed as "-200.00", return 200.00).
8. Provide realistic field-level confidence scores between 0.0 and 1.0 reflecting actual legibility, blur/scan quality, or label ambiguity.
9. Extract rawText containing a faithful plain-text transcription of the document.`;

const INVOICE_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    rawText: {
      type: Type.STRING,
      description: 'Plain-text OCR transcription of the invoice.',
    },
    vendorName: { type: Type.STRING, nullable: true },
    vendorTaxId: { type: Type.STRING, nullable: true },
    vendorAddress: { type: Type.STRING, nullable: true },
    invoiceNumber: { type: Type.STRING, nullable: true },
    invoiceDate: { type: Type.STRING, nullable: true },
    dueDate: { type: Type.STRING, nullable: true },
    purchaseOrderNumber: { type: Type.STRING, nullable: true },
    currency: { type: Type.STRING, nullable: true },
    lineItems: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          description: { type: Type.STRING },
          hsnSac: { type: Type.STRING, nullable: true },
          quantity: { type: Type.NUMBER, nullable: true },
          unitPrice: { type: Type.NUMBER, nullable: true },
          taxRate: { type: Type.NUMBER, nullable: true },
          amount: { type: Type.NUMBER, nullable: true },
          confidence: { type: Type.NUMBER },
        },
        required: ['description', 'confidence'],
      },
    },
    subtotal: { type: Type.NUMBER, nullable: true },
    tax: { type: Type.NUMBER, nullable: true },
    cgst: { type: Type.NUMBER, nullable: true },
    sgst: { type: Type.NUMBER, nullable: true },
    igst: { type: Type.NUMBER, nullable: true },
    discount: { type: Type.NUMBER, nullable: true },
    additionalCharges: { type: Type.NUMBER, nullable: true },
    grandTotal: { type: Type.NUMBER, nullable: true },
    notes: { type: Type.STRING, nullable: true },
    fieldConfidence: {
      type: Type.OBJECT,
      properties: {
        vendorName: { type: Type.NUMBER },
        vendorTaxId: { type: Type.NUMBER },
        invoiceNumber: { type: Type.NUMBER },
        invoiceDate: { type: Type.NUMBER },
        dueDate: { type: Type.NUMBER },
        purchaseOrderNumber: { type: Type.NUMBER },
        currency: { type: Type.NUMBER },
        lineItems: { type: Type.NUMBER },
        subtotal: { type: Type.NUMBER },
        tax: { type: Type.NUMBER },
        cgst: { type: Type.NUMBER },
        sgst: { type: Type.NUMBER },
        igst: { type: Type.NUMBER },
        discount: { type: Type.NUMBER },
        additionalCharges: { type: Type.NUMBER },
        grandTotal: { type: Type.NUMBER },
      },
    },
  },
  required: ['lineItems', 'fieldConfidence'],
};

export interface ExtractionOutput {
  data: InvoiceData;
  confidence: FieldConfidence;
  rawText: string;
  extractionMethod: string;
  processingMs: number;
}

export async function extractInvoiceFromBuffer(params: {
  buffer?: Buffer;
  mimeType: string;
  textContent?: string;
}): Promise<ExtractionOutput> {
  const startedAt = Date.now();
  const ai = getClient();

  const parts: Array<{ inlineData?: { mimeType: string; data: string }; text?: string }> = [];

  if (params.buffer && params.mimeType !== 'text/plain') {
    parts.push({
      inlineData: {
        mimeType: params.mimeType,
        data: params.buffer.toString('base64'),
      },
    });
    parts.push({
      text: 'Extract all structured invoice and receipt fields, line items, GST/tax details, and confidence scores from this document.',
    });
  } else if (params.textContent) {
    parts.push({
      text: `Extract all structured invoice and receipt fields, line items, GST/tax details, and confidence scores from the following invoice text:\n\n${params.textContent}`,
    });
  } else {
    throw new Error('No document buffer or text content provided for extraction.');
  }

  let lastMessage = 'Unknown OCR error';
  const backoffMs = [800, 1800];

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await ai.models.generateContent({
        model: OCR_MODEL,
        contents: { parts },
        config: {
          systemInstruction: EXTRACTION_SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: INVOICE_RESPONSE_SCHEMA,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const jsonStr = (response.text ?? '').trim();
      if (!jsonStr) {
        throw new Error('OCR engine returned an empty response.');
      }

      const parsed = parseJsonResponse(jsonStr);
      const { data, confidence } = normalizeExtractedPayload(parsed);
      const rawText =
        typeof parsed.rawText === 'string' && parsed.rawText.trim()
          ? parsed.rawText.trim()
          : params.textContent ?? '';

      return {
        data,
        confidence,
        rawText,
        extractionMethod: `${OCR_MODEL} (Multimodal OCR)`,
        processingMs: Date.now() - startedAt,
      };
    } catch (err) {
      const { message, retryable } = formatGeminiError(err);
      lastMessage = message;
      console.error(`[InvoiceIQ OCR attempt ${attempt + 1}/3 failed]`, message);
      if (!retryable || attempt >= 2) {
        break;
      }
      await new Promise((r) => setTimeout(r, backoffMs[attempt] ?? 1500));
    }
  }

  throw new Error(`Extraction failed: ${lastMessage}`);
}

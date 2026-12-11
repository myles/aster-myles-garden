import { OAuthResolverError } from "@atproto/oauth-resolver";
import { describe, expect, it } from "vitest";
import { z } from "zod";

describe("OAuth metadata validation", () => {
  it("preserves the validation failure when the provider is malformed", () => {
    const result = z.object({ issuer: z.string() }).safeParse({ issuer: 42 });
    if (result.success) {
      throw new Error("Expected invalid provider metadata.");
    }

    const error = OAuthResolverError.from(result.error);
    expect(error.message).toContain("issuer");
    expect(error.cause).toBe(result.error);
  });
});

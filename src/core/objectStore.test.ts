import { describe, expect, it } from "vitest";
import { parseListResponse } from "./objectStore";

describe("parseListResponse", () => {
  it("reads keys and the continuation token", () => {
    const xml = `<?xml version="1.0"?><ListBucketResult><IsTruncated>true</IsTruncated>
      <Contents><Key>events/a/0000000000</Key></Contents><Contents><Key>events/a&amp;b/1</Key></Contents>
      <NextContinuationToken>tok/1=</NextContinuationToken></ListBucketResult>`;
    expect(parseListResponse(xml)).toEqual({ keys: ["events/a/0000000000", "events/a&b/1"], next: "tok/1=" });
  });

  it("has no token on the last page", () => {
    expect(parseListResponse("<IsTruncated>false</IsTruncated>").next).toBeNull();
  });
});

describe("s3Error", () => {
  it("explains common AWS error codes", async () => {
    const { s3Error } = await import("./objectStore");
    const res = new Response(
      "<?xml version='1.0'?><Error><Code>SignatureDoesNotMatch</Code><Message>x</Message></Error>",
      { status: 403 },
    );
    const e = await s3Error("S3-Liste", res);
    expect(e.code).toBe("SignatureDoesNotMatch");
    expect(e.message).toContain("403 SignatureDoesNotMatch");
    expect(e.message).toContain("Secret Access Key");
  });
});

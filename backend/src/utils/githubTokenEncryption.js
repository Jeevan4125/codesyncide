import crypto from "crypto";

const getEncryptionKey = () => {
  const configuredKey = process.env.GITHUB_TOKEN_ENCRYPTION_KEY;
  if (!configuredKey || configuredKey.length < 32) {
    throw new Error("GitHub token encryption is not configured on the server.");
  }
  return crypto.createHash("sha256").update(configuredKey, "utf8").digest();
};

export const encryptGitHubToken = (token) => {
  if (typeof token !== "string" || !token) throw new Error("A GitHub token is required.");
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ["v1", iv.toString("base64url"), tag.toString("base64url"), ciphertext.toString("base64url")].join(":");
};

export const decryptGitHubToken = (encryptedToken) => {
  if (typeof encryptedToken !== "string") throw new Error("The stored GitHub token is invalid.");
  const [version, ivValue, tagValue, ciphertextValue] = encryptedToken.split(":");
  if (version !== "v1" || !ivValue || !tagValue || !ciphertextValue) {
    throw new Error("The stored GitHub token has an unsupported format.");
  }
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    getEncryptionKey(),
    Buffer.from(ivValue, "base64url"),
  );
  decipher.setAuthTag(Buffer.from(tagValue, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertextValue, "base64url")),
    decipher.final(),
  ]).toString("utf8");
};
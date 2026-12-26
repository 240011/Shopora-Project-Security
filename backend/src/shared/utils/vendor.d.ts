declare module "speakeasy" {
  export function generateSecret(options?: {
    issuer?: string;
    account?: string;
    length?: number;
  }): {
    base32: string | undefined;
    otpauthUrl: string | undefined;
  };
  export namespace totp {
    export function verify(options: {
      secret: string;
      encoding: string;
      token: string;
      window: number;
    }): boolean;
  }
}

declare module "qrcode" {
  export function toDataURL(text: string): Promise<string>;
}

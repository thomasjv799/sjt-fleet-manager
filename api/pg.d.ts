declare module "pg" {
  export class Client {
    constructor(config: any);
    connect(): Promise<void>;
    end(): Promise<void>;
    query(
      sql: string,
      params?: unknown[],
    ): Promise<{ rows: Record<string, any>[] }>;
  }
}

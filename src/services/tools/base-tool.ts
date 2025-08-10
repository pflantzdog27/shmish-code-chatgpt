/**
 * Base class for all tools
 */
export abstract class BaseTool {
  protected name: string;
  protected description: string;
  protected schema: any;

  constructor(name: string, description: string, schema: any) {
    this.name = name;
    this.description = description;
    this.schema = schema;
  }

  getName(): string {
    return this.name;
  }

  getDescription(): string {
    return this.description;
  }

  getSchema(): any {
    return this.schema;
  }

  abstract execute(parameters: any): Promise<any>;
}
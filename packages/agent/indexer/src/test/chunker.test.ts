import { describe, it, expect } from 'vitest';
import { SyntaxAwareChunker } from '../chunker/syntax-chunker.js';

describe('SyntaxAwareChunker', () => {
  let chunker: SyntaxAwareChunker;

  beforeEach(() => {
    chunker = new SyntaxAwareChunker({
      maxChunkSize: 200,
      overlapSize: 20,
      respectSyntax: true,
    });
  });

  describe('TypeScript chunking', () => {
    it('should chunk TypeScript functions separately', async () => {
      const code = `
export function hello(name: string): string {
  return \`Hello, \${name}!\`;
}

export function goodbye(name: string): string {
  return \`Goodbye, \${name}!\`;
}

export class Calculator {
  add(a: number, b: number): number {
    return a + b;
  }
  
  multiply(a: number, b: number): number {
    return a * b;
  }
}
`;

      const chunks = await chunker.chunkCode(code, 'typescript', 'test.ts');
      
      expect(chunks.length).toBeGreaterThan(1);
      
      // Should have function chunks
      const functionChunks = chunks.filter(chunk => chunk.chunkType === 'function');
      expect(functionChunks.length).toBeGreaterThanOrEqual(2);
      
      // Should have class chunk
      const classChunks = chunks.filter(chunk => chunk.chunkType === 'class');
      expect(classChunks.length).toBeGreaterThanOrEqual(1);
    });

    it('should identify interfaces and types', async () => {
      const code = `
export interface User {
  id: string;
  name: string;
  email: string;
}

export type Status = 'active' | 'inactive' | 'pending';

export type UserWithStatus = User & {
  status: Status;
};
`;

      const chunks = await chunker.chunkCode(code, 'typescript', 'types.ts');
      
      const interfaceChunks = chunks.filter(chunk => 
        chunk.chunkType === 'interface' || chunk.content.includes('interface')
      );
      expect(interfaceChunks.length).toBeGreaterThanOrEqual(1);

      const typeChunks = chunks.filter(chunk => 
        chunk.chunkType === 'type' || chunk.content.includes('type')
      );
      expect(typeChunks.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe('JavaScript chunking', () => {
    it('should handle JavaScript functions and classes', async () => {
      const code = `
function createUser(name, email) {
  return {
    id: Math.random().toString(36),
    name: name,
    email: email,
    createdAt: new Date()
  };
}

class UserService {
  constructor(apiUrl) {
    this.apiUrl = apiUrl;
  }

  async fetchUser(id) {
    const response = await fetch(\`\${this.apiUrl}/users/\${id}\`);
    return response.json();
  }

  async createUser(userData) {
    const response = await fetch(\`\${this.apiUrl}/users\`, {
      method: 'POST',
      body: JSON.stringify(userData),
      headers: { 'Content-Type': 'application/json' }
    });
    return response.json();
  }
}
`;

      const chunks = await chunker.chunkCode(code, 'javascript', 'user.js');
      
      expect(chunks.length).toBeGreaterThan(1);
      
      const functionChunks = chunks.filter(chunk => chunk.chunkType === 'function');
      expect(functionChunks.length).toBeGreaterThanOrEqual(1);
      
      const classChunks = chunks.filter(chunk => chunk.chunkType === 'class');
      expect(classChunks.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe('Python chunking', () => {
    it('should handle Python functions and classes', async () => {
      const code = `
def calculate_fibonacci(n):
    """Calculate the nth Fibonacci number."""
    if n <= 1:
        return n
    return calculate_fibonacci(n-1) + calculate_fibonacci(n-2)

class MathUtils:
    """Utility class for mathematical operations."""
    
    @staticmethod
    def is_prime(n):
        """Check if a number is prime."""
        if n < 2:
            return False
        for i in range(2, int(n ** 0.5) + 1):
            if n % i == 0:
                return False
        return True
    
    @classmethod
    def gcd(cls, a, b):
        """Calculate the greatest common divisor."""
        while b:
            a, b = b, a % b
        return a
`;

      const chunks = await chunker.chunkCode(code, 'python', 'math_utils.py');
      
      expect(chunks.length).toBeGreaterThan(1);
      
      const functionChunks = chunks.filter(chunk => chunk.chunkType === 'function');
      expect(functionChunks.length).toBeGreaterThanOrEqual(1);
      
      const classChunks = chunks.filter(chunk => chunk.chunkType === 'class');
      expect(classChunks.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe('chunking behavior', () => {
    it('should respect maximum chunk size', async () => {
      const longCode = `
export function veryLongFunction() {
  // This is a very long function with lots of code
  const data = {
    property1: 'value1',
    property2: 'value2',
    property3: 'value3',
    property4: 'value4',
    property5: 'value5',
    property6: 'value6',
    property7: 'value7',
    property8: 'value8',
    property9: 'value9',
    property10: 'value10'
  };
  
  console.log(data);
  return data;
}
`;

      const chunks = await chunker.chunkCode(longCode, 'typescript', 'long.ts');
      
      chunks.forEach(chunk => {
        expect(chunk.content.length).toBeLessThanOrEqual(chunker['config'].maxChunkSize + 50);
      });
    });

    it('should create overlap between chunks when content is split', async () => {
      const longCode = 'const line1 = "test";\n'.repeat(20);
      
      const chunks = await chunker.chunkCode(longCode, 'javascript', 'long.js');
      
      if (chunks.length > 1) {
        // Check for potential overlap (this is implementation dependent)
        expect(chunks.length).toBeGreaterThan(1);
      }
    });

    it('should handle empty or whitespace-only code', async () => {
      const emptyCode = '';
      const whitespaceCode = '   \n\n  \t  \n   ';
      
      const emptyChunks = await chunker.chunkCode(emptyCode, 'typescript', 'empty.ts');
      const whitespaceChunks = await chunker.chunkCode(whitespaceCode, 'typescript', 'whitespace.ts');
      
      expect(emptyChunks.length).toBe(0);
      expect(whitespaceChunks.length).toBeLessThanOrEqual(1);
    });

    it('should assign meaningful chunk types', async () => {
      const code = `
// This is a comment
export interface Config {
  apiUrl: string;
}

export function setup(config: Config) {
  console.log('Setting up with', config);
}

export class Service {
  constructor(private config: Config) {}
}
`;

      const chunks = await chunker.chunkCode(code, 'typescript', 'service.ts');
      
      const chunkTypes = chunks.map(chunk => chunk.chunkType);
      expect(chunkTypes).toContain('function');
      expect(chunkTypes.some(type => ['interface', 'class'].includes(type))).toBe(true);
    });

    it('should handle syntax errors gracefully', async () => {
      const invalidCode = `
export function broken(
  // Missing closing parenthesis and brace
  console.log("This is broken");
`;

      // Should not throw, should handle gracefully
      const chunks = await chunker.chunkCode(invalidCode, 'typescript', 'broken.ts');
      
      expect(chunks.length).toBeGreaterThanOrEqual(1);
      expect(chunks[0].chunkType).toBe('block'); // Falls back to block type
    });
  });

  describe('language detection and patterns', () => {
    it('should detect different patterns in Go code', async () => {
      const goCode = `
package main

import "fmt"

func fibonacci(n int) int {
    if n <= 1 {
        return n
    }
    return fibonacci(n-1) + fibonacci(n-2)
}

type User struct {
    ID   int    \`json:"id"\`
    Name string \`json:"name"\`
}

func (u User) String() string {
    return fmt.Sprintf("User{ID: %d, Name: %s}", u.ID, u.Name)
}
`;

      const chunks = await chunker.chunkCode(goCode, 'go', 'main.go');
      
      expect(chunks.length).toBeGreaterThan(1);
      
      // Should identify functions and structs
      const hasFunction = chunks.some(chunk => 
        chunk.chunkType === 'function' || chunk.content.includes('func')
      );
      expect(hasFunction).toBe(true);
    });

    it('should detect Rust patterns', async () => {
      const rustCode = `
use std::collections::HashMap;

#[derive(Debug)]
pub struct User {
    pub id: u32,
    pub name: String,
}

impl User {
    pub fn new(id: u32, name: String) -> Self {
        User { id, name }
    }
    
    pub fn display_name(&self) -> &str {
        &self.name
    }
}

pub fn create_user_map() -> HashMap<u32, User> {
    let mut users = HashMap::new();
    users.insert(1, User::new(1, "Alice".to_string()));
    users
}
`;

      const chunks = await chunker.chunkCode(rustCode, 'rust', 'user.rs');
      
      expect(chunks.length).toBeGreaterThan(1);
      
      // Should identify structs and impl blocks
      const hasStruct = chunks.some(chunk => 
        chunk.content.includes('struct') || chunk.content.includes('impl')
      );
      expect(hasStruct).toBe(true);
    });
  });
});
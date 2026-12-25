module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src'],
  testMatch: ['**/__tests__/**/*.test.ts'],
  testTimeout: 20000,
  maxWorkers: 2,
  transform: {
    '^.+\\.ts$': ['ts-jest', {
      useESM: false,
      tsconfig: {
        target: 'ES2022',
        module: 'CommonJS',
        moduleResolution: 'Node',
        esModuleInterop: true,
        strict: true,
        skipLibCheck: true,
        types: ['node', 'jest'],
      },
    }],
  },
  moduleNameMapper: {
    // packages/shared ships ESM-only output; point tests at the TS source, as backend/jest.config.cjs does.
    '^@open-tms/shared$': '<rootDir>/../packages/shared/src/index.ts',
    '^(\\.{1,2}/.*)\\.js$': '$1',
  },
};

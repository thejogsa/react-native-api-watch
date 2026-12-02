module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testMatch: ['<rootDir>/__tests__/**/*.test.ts'],
  globals: { 'ts-jest': { tsconfig: { rootDir: '.', target: 'ES2017', module: 'commonjs', strict: true, esModuleInterop: true, jsx: 'react-jsx' } } },
};

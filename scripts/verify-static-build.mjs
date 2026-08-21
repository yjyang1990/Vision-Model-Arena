import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const distributionDirectory = path.resolve('dist');
const forbiddenValues = [
  'test-secret-key-123456',
  'e2e-openai-secret-key',
  'e2e-anthropic-secret-key',
  'e2e-config-secret-key',
  'third-model-secret-key',
];
const textExtensions = new Set(['.html', '.js', '.css', '.json', '.txt']);

async function collectFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map((entry) => {
      const resolved = path.join(directory, entry.name);
      return entry.isDirectory() ? collectFiles(resolved) : Promise.resolve([resolved]);
    }),
  );
  return nested.flat();
}

const files = await collectFiles(distributionDirectory);
if (files.length === 0) {
  throw new Error('dist 为空，静态构建校验失败');
}
if (files.some((file) => file.endsWith('.map'))) {
  throw new Error('生产构建不应包含 Source Map');
}
if (files.some((file) => /(?:^|\/)(?:api|functions?)(?:\/|$)/i.test(file))) {
  throw new Error('dist 中出现服务端 API 或 Function 目录');
}

for (const file of files) {
  if (!textExtensions.has(path.extname(file))) continue;
  const contents = await readFile(file, 'utf8');
  for (const forbiddenValue of forbiddenValues) {
    if (contents.includes(forbiddenValue)) {
      throw new Error(`静态产物包含测试密钥: ${path.relative(distributionDirectory, file)}`);
    }
  }
  if (/VITE_[A-Z0-9_]*(?:KEY|SECRET|TOKEN)/.test(contents)) {
    throw new Error(`静态产物包含凭据型 VITE 变量: ${path.relative(distributionDirectory, file)}`);
  }
}

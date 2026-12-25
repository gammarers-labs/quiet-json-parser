import { ProjenTypeScriptProject } from '@gammarers/projen-projects';
const project = new ProjenTypeScriptProject({
  name: 'quiet-json-parser',
  description:
    'Parse and stringify JSON safely by handling keys commonly used for prototype pollution, with fallbacks and optional runtime validation.',
  keywords: [
    'fallback',
    'json',
    'json-parse',
    'json-stringify',
    'prototype-pollution',
    'typescript',
    'validation',
  ],
  repositoryUrl: 'https://github.com/gammarers-labs/quiet-json-parser.git',
  releaseToNpm: true,
  npmTrustedPublishing: true,
  devDeps: [
    '@gammarers/projen-projects@^0.9.2',
  ],
});
project.synth();
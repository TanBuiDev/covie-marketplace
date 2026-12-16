import nextVitals from 'eslint-config-next/core-web-vitals';

const config = [
  {
    ignores: [
      '.next/**',
      'node_modules/**',
      '.storybook/**',
      'preview-server/**',
      'src/components/atoms/**',
      'src/components/cells/**',
      'src/components/molecules/**',
      'src/components/organisms/**',
      'src/components/providers/**',
      'src/components/sections/**',
      'src/lib/data/**',
      'src/lib/helpers/**',
      'src/lib/client.ts',
      'src/data/**',
      'src/hooks/**',
      'src/icons/**',
      'src/types/**',
      'src/const/**',
    ],
  },
  ...nextVitals,
  {
    rules: {
      '@next/next/no-img-element': 'off',
    },
  },
];

export default config;

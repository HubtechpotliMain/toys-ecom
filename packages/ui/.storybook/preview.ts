import type { Preview } from '@storybook/react';
import React from 'react';
import '../src/globals.css';

const withTheme = (Story: React.FC, context: { globals: { theme?: string } }) => {
  const theme = context.globals.theme ?? 'light';
  React.useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);
  return <Story />;
};

const preview: Preview = {
  decorators: [withTheme],
  globalTypes: {
    theme: {
      name: 'Theme',
      description: 'Light / dark brand preview',
      defaultValue: 'light',
      toolbar: {
        icon: 'circlehollow',
        items: [
          { value: 'light', title: 'Light' },
          { value: 'dark', title: 'Dark' },
        ],
      },
    },
  },
  parameters: {
    controls: { matchers: { color: /(background|color)$/i, date: /Date$/i } },
    backgrounds: {
      default: 'cloud',
      values: [
        { name: 'cloud', value: 'hsl(60 9% 98%)' },
        { name: 'snow', value: '#ffffff' },
        { name: 'midnight', value: 'hsl(0 0% 7%)' },
      ],
    },
  },
};

export default preview;

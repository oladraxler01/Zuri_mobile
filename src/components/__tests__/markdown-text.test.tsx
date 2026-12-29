import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { MarkdownText } from '@/components/markdown-text';

describe('MarkdownText', () => {
  it('renders a fenced code block as one block, without the backticks', async () => {
    await render(<MarkdownText text={'Before\n```\nconst x = 1;\nconsole.log(x);\n```\nAfter'} />);
    expect(screen.getByText('const x = 1;\nconsole.log(x);')).toBeTruthy();
    expect(screen.queryByText(/```/)).toBeNull();
    expect(screen.getByText('After')).toBeTruthy();
  });

  it('shows _underscore italics_ without the underscores (the "answer was cut off" note)', async () => {
    await render(<MarkdownText text={'_The answer was cut off_'} />);
    expect(screen.getByText('The answer was cut off')).toBeTruthy();
  });

  it('shows maths as readable text, but leaves code as it was written', async () => {
    await render(<MarkdownText text={'Water is $\\text{H}_2\\text{O}$\n```\n\\frac{1}{2}\n```'} />);
    expect(screen.getByText('Water is H₂O')).toBeTruthy();
    expect(screen.getByText('\\frac{1}{2}')).toBeTruthy();
  });

  it('keeps snake_case words as they are', async () => {
    await render(<MarkdownText text={'Use my_var_name here'} />);
    expect(screen.getByText('Use my_var_name here')).toBeTruthy();
  });

  it('turns [text](url) into a link and > into a quote', async () => {
    await render(<MarkdownText text={'See [the docs](https://example.com/a)\n> Quoted line'} />);
    expect(screen.getByRole('link')).toHaveTextContent('the docs');
    expect(screen.getByText('Quoted line')).toBeTruthy();
  });

  it('renders a table as rows and drops the separator line', async () => {
    await render(<MarkdownText text={'| Term | Meaning |\n|---|---|\n| BST | Binary search tree |'} />);
    expect(screen.getByText('Term')).toBeTruthy();
    expect(screen.getByText('Binary search tree')).toBeTruthy();
    expect(screen.queryByText(/---/)).toBeNull();
  });

  it('still handles headings, bullets, numbers and bold', async () => {
    await render(<MarkdownText text={'# Title\n- one\n2. two\n**bold** text'} />);
    expect(screen.getByRole('header')).toHaveTextContent('Title');
    expect(screen.getByText('one')).toBeTruthy();
    expect(screen.getByText('two')).toBeTruthy();
    expect(screen.getByText('bold')).toBeTruthy();
  });
});

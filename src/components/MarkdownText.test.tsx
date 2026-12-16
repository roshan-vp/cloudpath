import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MarkdownText } from './MarkdownText';

describe('MarkdownText', () => {
  it('renders headings, bold spacing fixes, lists, inline code, and links cleanly', () => {
    const sample = [
      '**Your 10-minute power-step**',
      '',
      '**Task:**Open the AWS console and run `aws sts get-caller-identity`.',
      '',
      '1. **Open** https://aws.amazon.com/free and sign in.',
      '2. **Launch** a `t2.micro` instance.',
      '',
      '- Keep the default VPC',
      '- Terminate when done',
    ].join('\n');

    render(<MarkdownText text={sample} />);

    expect(screen.getByRole('heading', { name: 'Your 10-minute power-step' })).toBeInTheDocument();
    expect(screen.getByText('Task:').tagName).toBe('STRONG');
    expect(screen.getByText(/Open the AWS console/)).toBeInTheDocument();
    expect(screen.getByText('aws sts get-caller-identity').tagName).toBe('CODE');

    const link = screen.getByRole('link', { name: 'https://aws.amazon.com/free' });
    expect(link).toHaveAttribute('href', 'https://aws.amazon.com/free');

    const listItems = screen.getAllByRole('listitem');
    expect(listItems).toHaveLength(4);
  });
});

import { cn } from '../../utils/cn';

export default function Card({ as: Tag = 'div', padded = true, className, children, ...rest }) {
  return (
    <Tag
      className={cn('min-w-0 rounded-lg border border-line bg-surface', padded && 'p-5', className)}
      {...rest}
    >
      {children}
    </Tag>
  );
}

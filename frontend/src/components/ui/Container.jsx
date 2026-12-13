import { cn } from '../../utils/cn';

// Centers content at 1120px and keeps a 16px gutter that also clears phone side bars.
export default function Container({ as: Tag = 'div', className, children, ...rest }) {
  return (
    <Tag
      className={cn(
        'mx-auto w-full max-w-[1120px] pl-[max(16px,env(safe-area-inset-left,0px))] pr-[max(16px,env(safe-area-inset-right,0px))]',
        className,
      )}
      {...rest}
    >
      {children}
    </Tag>
  );
}

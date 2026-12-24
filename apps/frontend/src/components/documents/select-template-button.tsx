import { Button, type ButtonProps } from '@/components/ui/button';

type SelectTemplateButtonProps = Pick<ButtonProps, 'onClick' | 'disabled' | 'aria-describedby'> & {
  templateTitle: string;
  isCreating?: boolean;
};

export function SelectTemplateButton({ templateTitle, isCreating, disabled, ...props }: SelectTemplateButtonProps) {
  const label = isCreating ? 'กำลังสร้างเอกสาร...' : 'ใช้เทมเพลตนี้';

  return (
    <Button type="button" disabled={disabled || isCreating} aria-label={`${label} ${templateTitle}`} {...props}>
      {label}
    </Button>
  );
}

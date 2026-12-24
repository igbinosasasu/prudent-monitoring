"use client";

import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";

type SegmentedControlProps<Value extends string> = {
  label: string;
  options: readonly { value: Value; label: string }[];
  value: Value;
  onValueChange: (value: Value) => void;
};

export function SegmentedControl<Value extends string>({
  label,
  options,
  value,
  onValueChange,
}: SegmentedControlProps<Value>) {
  return (
    <RadioGroup
      aria-label={label}
      value={value}
      onValueChange={(next) => {
        const option = options.find((candidate) => candidate.value === next);
        if (option) onValueChange(option.value);
      }}
      className="inline-flex h-10 w-fit items-center gap-0.5 rounded-full bg-secondary p-1 pointer-coarse:h-11"
    >
      {options.map((option) => (
        <Radio.Root
          key={option.value}
          value={option.value}
          className="inline-flex h-full items-center rounded-full px-3.5 text-label whitespace-nowrap text-muted-foreground transition-colors duration-150 hover:text-foreground data-checked:bg-thumb data-checked:text-foreground data-checked:shadow-card"
        >
          {option.label}
        </Radio.Root>
      ))}
    </RadioGroup>
  );
}

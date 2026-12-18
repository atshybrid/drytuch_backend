export type FieldErrors<T extends Record<string, unknown> = Record<string, unknown>> = Partial<
  Record<keyof T, string>
>;

export type FormValidator<T extends Record<string, unknown>> = (values: T) => FieldErrors<T>;

export type SelectOption = {
  value: string;
  label: string;
  description?: string;
  disabled?: boolean;
};

export type SearchSelectProps = {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyLabel?: string;
  disabled?: boolean;
  loading?: boolean;
  onSearch?: (query: string) => void;
  error?: string;
  id?: string;
  label?: string;
};

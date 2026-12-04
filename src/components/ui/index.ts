// Shared, presentational UI primitives. No data access, auth or business rules in here;
// stateful client behaviour lives in src/hooks.
export { Alert } from "./alert";
export { Badge, type BadgeTone } from "./badge";
export { Button, type ButtonProps, type ButtonSize, type ButtonVariant } from "./button";
export { DataTable, DataTableSkeleton, type DataTableColumn, type DataTableProps } from "./data-table";
export { EmptyState } from "./empty-state";
export { FlashToast } from "./flash-toast";
export { FormField, type FormFieldProps } from "./form-field";
export { LoadingRegion, Skeleton, SkeletonText } from "./skeleton";
export { Spinner } from "./spinner";
export { StatCard, StatCardSkeleton, StatGrid, type StatCardProps, type StatTone } from "./stat-card";
export { SubmitButton } from "./submit-button";
export { Toaster } from "./toaster";

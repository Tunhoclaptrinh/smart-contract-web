import type { MenuProps } from "antd";
import React from "react";
import type {
  ColumnType,
  TableProps,
  TablePaginationConfig,
} from "antd/es/table";
import type { StatisticsItem } from "../types";
export type FilterValue =
  string | number | boolean | (string | number | boolean)[] | null | undefined;
export interface ExportOptions {
  scope: "page" | "all" | "custom";
  format: "csv" | "json";
  columns?: string[];
  limit?: number;
}
export interface FilterOption {
  label: string;
  value: string | number | boolean;
}
export interface FilterConfig {
  key: string;
  label?: string;
  placeholder?: string;
  type?: "select" | "input" | "date" | "date-range" | "number";
  options?: FilterOption[];
  operators?: (
    | "eq"
    | "ne"
    | "gt"
    | "gte"
    | "lt"
    | "lte"
    | "like"
    | "not_like"
    | "in"
    | "nin"
    | "ilike"
  )[];
  defaultOperator?:
    | "eq"
    | "ne"
    | "gt"
    | "gte"
    | "lt"
    | "lte"
    | "like"
    | "not_like"
    | "in"
    | "nin"
    | "ilike";
  colSpan?: number;
  hidden?: boolean;
  disabled?: boolean;
}
export interface DataTableColumn<
  T = Record<string, unknown>,
> extends ColumnType<T> {
  sortable?: boolean;
  resizable?: boolean;
  searchable?: boolean;
  minWidth?: number;
  maxWidth?: number;
  required?: boolean;
  hidden?: boolean;
  exportHidden?: boolean;
}
export interface DataTableProps<T = Record<string, unknown>> extends Omit<
  TableProps<T>,
  | "title"
  | "onChange"
  | "onSelect"
  | "onScroll"
  | "pagination"
  | "columns"
  | "rowKey"
  | "loading"
> {
  /**
   * Lets the viewer hide and show columns from the toolbar; the choice is kept in this browser
   * under `storageKey`. The first column, `required` columns and actions always stay.
   */
  columnSettings?: { storageKey: string } | false;
  /** Below 576px, render each row as a card (first column as heading) instead of a wide table. */
  mobileCards?: boolean;
  data?: T[];
  dataSource?: T[];
  loading?: boolean;
  columns?: DataTableColumn<T>[];
  importColumns?: DataTableColumn<T>[];
  onAdd?: () => void;
  creatable?:
    | boolean
    | {
        accessible: boolean;
        behavior?: "hide" | "disable";
      };
  onView?: (record: T) => void;
  onEdit?: (record: T) => void;
  onDelete?: (id: string | number) => void;
  onRefresh?: () => void;
  pagination?: TablePaginationConfig | false;
  onPaginationChange?: (
    pagination: TablePaginationConfig,
    filters: Record<string, (string | number | boolean)[] | null>,
    sorter: Parameters<NonNullable<TableProps<T>["onChange"]>>[2],
  ) => void;
  searchable?: boolean;
  searchPlaceholder?: string;
  searchValue?: string;
  onSearch?: (value: string) => void;
  hideGlobalSearch?: boolean;
  headerContent?: React.ReactNode;
  statistics?: React.ReactNode;
  statisticsData?: StatisticsItem[];
  statisticsTitle?: React.ReactNode;
  filters?: FilterConfig[];
  filterValues?: Record<string, unknown>;
  onFilterChange?: (key: string, value: FilterValue) => void;
  onClearFilters?: () => void;
  onFilterReset?: () => void;
  fieldLabelMap?: Record<string, string>;
  customValueMap?: Record<string, string>;
  sortable?: boolean;
  defaultSort?: { field?: string; order?: "ascend" | "descend" | null };
  showActions?: boolean;
  actionsWidth?: number;
  customActions?: (record: T) => React.ReactNode;
  actionColumnProps?: ColumnType<T>;
  actionPosition?: "left" | "right";
  batchOperations?:
    | boolean
    | {
        accessible: boolean;
        behavior?: "hide" | "disable";
      };
  onBatchDelete?: (keys: React.Key[]) => void;
  selectedRowKeys?: React.Key[];
  onSelectChange?: (keys: React.Key[], rows?: T[]) => void;
  batchActions?: NonNullable<MenuProps["items"]>;
  importable?:
    | boolean
    | {
        accessible: boolean;
        behavior?: "hide" | "disable";
      };
  importLoading?: boolean;
  exportable?:
    | boolean
    | {
        accessible: boolean;
        behavior?: "hide" | "disable";
      };
  exportLoading?: boolean;
  exportFilename?: string;
  onImport?: (file: File) => void;
  onValidateImport?: (file: File) => Promise<unknown>;
  onDownloadTemplate?: (
    selectedCols?: string[],
    withMockData?: boolean,
  ) => void;
  onExport?: (options: ExportOptions) => void;
  title?: React.ReactNode;
  subtitle?: string;
  extra?: React.ReactNode;
  rowKey?: string | ((record: T) => string);
  size?: "small" | "middle" | "large";
  bordered?: boolean;
  scroll?: TableProps<T>["scroll"];
  emptyText?: string;
  rowSelection?: TableProps<T>["rowSelection"];
  showAlert?: boolean;
  alertMessage?: string;
  alertType?: "success" | "info" | "warning" | "error";
  saveColumnWidths?: boolean;
  columnResizeKey?: string;
  onColumnResize?: (key: string, width: number) => void;
  hideCard?: boolean;
  tabs?: {
    key: string;
    label: React.ReactNode;
  }[];
  activeTab?: string;
  onTabChange?: (key: string) => void;
  searchFields?: (keyof T | string)[];
}

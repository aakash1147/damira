export interface MasterDataRecord {
  id: string;
  name: string;
  code?: string;
  iso2?: string;
  iso3?: string;
  phoneCode?: string;
  gstCode?: string;
  title?: string;
  description?: string;
  isActive?: boolean;
  countryId?: string;
  stateId?: string;
  country?: { id: string; name: string; iso2?: string };
  state?: { id: string; name: string; code?: string };
}

export interface AuditLogRecord {
  id: string;
  module?: string;
  action?: string;
  details?: unknown;
  createdAt?: string;
  recordId?: string;
  ipAddress?: string;
  oldValues?: unknown;
  newValues?: unknown;
  user?: {
    username: string;
    employee?: { firstName: string; lastName: string };
  };
}

export interface UserRecord {
  id: string;
  username: string;
  status: 'ACTIVE' | 'INACTIVE' | string;
  email?: string;
  fullName?: string;
  employeeCode?: string;
  failedLoginAttempts?: number;
  lastLoginAt?: string | null;
  roles?: { name: string }[];
}

export interface RoleRecord {
  id: string;
  name: string;
  slug?: string;
  description?: string;
  isSystemRole?: boolean;
  userCount?: number;
  permissionCount?: number;
  permissions?: RolePermission[];
}

export interface RolePermission {
  module: string;
  slug: string;
  description?: string;
}

export interface CustomerImportPreview {
  rows: CustomerImportPreviewRow[];
  totalRows: number;
  validCount: number;
  errorCount: number;
}

export interface CustomerImportPreviewRow {
  rowNumber: number;
  isValid: boolean;
  errors?: string[];
  firstName?: string;
  lastName?: string;
  customerType?: string;
  mobile?: string;
  companyName?: string;
  cityName?: string;
  stateCodeOrName?: string;
}

export interface CustomerImportSummary {
  totalRecords?: number;
  successRecords?: number;
  failedRecords?: number;
  id?: string;
}

export interface CustomerImportHistoryRecord {
  id: string;
  fileName?: string;
  fileFormat?: string;
  duplicateStrategy?: string;
  uploadedBy?: {
    username?: string;
    employee?: { firstName?: string; lastName?: string };
  };
  totalRecords?: number;
  successRecords?: number;
  failedRecords?: number;
  status?: string;
  createdAt?: string;
}

export interface ResetPasswordResult {
  username?: string;
  temporaryPassword?: string;
  [key: string]: unknown;
}

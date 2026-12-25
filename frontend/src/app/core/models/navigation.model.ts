export interface NavItem {
  label: string;
  icon: string;
  route?: string;
  module?: string;
  action?: string;
  anyPermissions?: { module: string; action: string }[];
  allPermissions?: { module: string; action: string }[];
  children?: NavItem[];
}

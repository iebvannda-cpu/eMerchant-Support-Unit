export interface SystemUser {
  id: string;
  name: string;
  username: string;
  role: string;
  status: 'Active' | 'Inactive';
  email: string;
  permissions: string[];
}

export const INITIAL_SYSTEM_USERS: SystemUser[] = [
  {
    id: 'user1',
    name: 'User One',
    username: 'user1',
    role: 'Support / Maker',
    status: 'Active',
    email: 'user1@emerchantsupport.com',
    permissions: ['Merchant Creation', 'Profile Amendment', 'Ticket Intake'],
  },
  {
    id: 'user2',
    name: 'IEB Vannda',
    username: 'vandain_ieb',
    role: 'Senior Admin / Checker',
    status: 'Active',
    email: 'ieb.vannda@gmail.com',
    permissions: ['Maker-Checker Approval', 'Gateway Control', 'System Audit', 'User Management'],
  },
  {
    id: 'user3',
    name: 'Sokha Rith',
    username: 'sokharith',
    role: 'Underwriting Specialist',
    status: 'Active',
    email: 'sokharith@emerchantsupport.com',
    permissions: ['Merchant Underwriting', 'KYC Verification', 'Field Inspection'],
  },
];

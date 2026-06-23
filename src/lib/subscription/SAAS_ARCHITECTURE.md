# MfgCal — SaaS Subscription, Licensing & Tenant Management Architecture v1.0

## 1. Multi-Tenant Architecture

```
┌─────────────────────────────────────────────────────────┐
│                   SINGLE DATABASE (D1)                    │
│                                                           │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐ ┌──────────┐  │
│  │ Tenant A │ │ Tenant B │ │ Tenant C │ │ Tenant D │  │
│  │company_id│ │company_id│ │company_id│ │company_id│  │
│  └──────────┘ └──────────┘ └──────────┘ └──────────┘  │
│                                                           │
│  Every query: WHERE company_id = ?                        │
│  No cross-tenant access possible                          │
└─────────────────────────────────────────────────────────┘
```

**Isolation**: Row-level via `company_id` on every table. Enforced at application layer (middleware + service functions).

## 2. Subscription Plans

| | Free Trial | Starter | Professional | Enterprise |
|---|---|---|---|---|
| **Price/mo** | ₹0 | ₹2,999 | ₹6,999 | Custom |
| **Price/yr** | ₹0 | ₹29,999 | ₹69,999 | Custom |
| **Users** | 5 | 10 | 50 | Unlimited |
| **RFQs** | 25 | 500 | 5,000 | Unlimited |
| **Customers** | 25 | 250 | Unlimited | Unlimited |
| **Storage** | 2 GB | 10 GB | 100 GB | Custom |
| **Core RFQ** | ✅ | ✅ | ✅ | ✅ |
| **Notifications** | ❌ | ✅ | ✅ | ✅ |
| **Customer Intel** | ❌ | ✅ | ✅ | ✅ |
| **Advanced Analytics** | ❌ | ❌ | ✅ | ✅ |
| **Workflow Templates** | ❌ | ❌ | ✅ | ✅ |
| **Revision Mgmt** | ❌ | ❌ | ✅ | ✅ |
| **Forecasting** | ❌ | ❌ | ✅ | ✅ |
| **SSO** | ❌ | ❌ | ❌ | ✅ |
| **Multi-Plant** | ❌ | ❌ | ❌ | ✅ |
| **Custom Branding** | ❌ | ❌ | ❌ | ✅ |
| **API Access** | ❌ | ❌ | ❌ | ✅ |

## 3. Feature Gating System

```typescript
// Middleware check before feature access
if (!await hasFeature(db, companyId, 'advanced_analytics')) {
  return redirect('/workspace/upgrade?feature=advanced_analytics');
}
```

### Gated Features
| Feature | Min Plan |
|---------|----------|
| rfq_management | Trial |
| customer_management | Trial |
| basic_dashboard | Trial |
| email_notifications | Starter |
| customer_intelligence | Starter |
| advanced_analytics | Professional |
| workflow_templates | Professional |
| revision_management | Professional |
| forecasting | Professional |
| sso | Enterprise |
| multi_plant | Enterprise |
| api_access | Enterprise |

## 4. License Enforcement

| Action | Check | Exceeded Behavior |
|--------|-------|-------------------|
| Create User | `canCreateUser()` | Block + show upgrade prompt |
| Create RFQ | `canCreateRfq()` | Block + show upgrade prompt |
| Create Customer | `canCreateCustomer()` | Block + show upgrade prompt |
| Upload File | `canUploadFile()` | Block + show storage alert |
| Access Feature | `hasFeature()` | Redirect to upgrade page |

**Read-only mode**: When trial expires or subscription suspended, all data remains visible but creation/edit is blocked.

## 5. Trial Lifecycle

```
Signup → Trial (14 days) → [Upgrade] → Active
                         → [Expire]  → Read-Only → [Upgrade] → Active
                                                 → [30 days] → Data Archive
```

### Trial Reminders
| Trigger | Action |
|---------|--------|
| 7 days remaining | Email reminder |
| 3 days remaining | Email + in-app banner |
| 1 day remaining | Email + urgent banner |
| Expired | Workspace → read-only, upgrade modal |

## 6. Usage Tracking

Updated on every create operation:
```typescript
await incrementUsage(db, companyId, 'rfqs_count');
await incrementStorage(db, companyId, fileSize);
```

### Usage Dashboard Widget
```
Users:     3 / 10    ████████░░ 30%
RFQs:    142 / 500   ████████████████████████████░░ 28%
Storage: 2.3 / 10 GB ████████████░░░░░░░░░░░░░░░░░ 23%
```

### Storage Alerts
| Threshold | Action |
|-----------|--------|
| 80% | Warning email + in-app alert |
| 90% | Urgent email + banner |
| 100% | Block uploads, upgrade required |

## 7. Billing Engine

### Supported Providers
| Provider | Region | Currencies |
|----------|--------|-----------|
| Razorpay | India | INR |
| Stripe | Global | USD, EUR, GBP |
| Bank Transfer | All | All |
| Manual Invoice | Enterprise | All |

### Invoice Generation
```
INV-{YYYY}-{MM}-{XXXX}
```
Auto-generated on subscription start/renewal.

## 8. Database Schema

| Table | Purpose |
|-------|---------|
| subscription_plans | Plan definitions (4 plans) |
| subscriptions | Tenant → plan mapping + status |
| tenant_usage | Real-time usage counters |
| invoices | Billing records |
| payments | Payment transactions |
| subscription_logs | Audit trail |

## 9. API Specifications

| Method | Endpoint | Purpose |
|--------|----------|---------|
| GET | /api/subscription | Current subscription info + usage |
| GET | /api/subscription/plans | Available plans |
| POST | /api/subscription/upgrade | Upgrade plan |
| POST | /api/subscription/cancel | Cancel subscription |
| GET | /api/subscription/invoices | Invoice history |
| GET | /api/subscription/usage | Detailed usage breakdown |
| POST | /api/subscription/payment | Process payment |
| GET | /api/admin/tenants | Super admin: all tenants |
| GET | /api/admin/revenue | Super admin: revenue metrics |

## 10. Security Model

| Role | View Plan | Upgrade | Cancel | View Invoices |
|------|-----------|---------|--------|---------------|
| Users | ❌ | ❌ | ❌ | ❌ |
| Management | ✅ | ❌ | ❌ | ✅ |
| Admin/Owner | ✅ | ✅ | ✅ | ✅ |
| Super Admin | ✅ All | ✅ All | ✅ All | ✅ All |

## 11. Super Admin Portal

MfgCal internal team only. Manages all tenants.

| Feature | Purpose |
|---------|---------|
| Tenant list | All companies with plan, status, usage |
| Revenue dashboard | MRR, ARR, growth, churn |
| Plan management | Edit plan features/limits/pricing |
| Tenant override | Extend trial, adjust limits |
| System health | DB size, API calls, errors |

## 12. File Manifest

| File | Lines | Purpose |
|---|---|---|
| `migrations/036_saas_subscription.sql` | 115 | 6 tables + 4 default plans |
| `src/lib/subscription/engine.ts` | 208 | Feature gating, license enforcement, usage tracking, subscription management |
| `src/lib/subscription/SAAS_ARCHITECTURE.md` | — | This document |

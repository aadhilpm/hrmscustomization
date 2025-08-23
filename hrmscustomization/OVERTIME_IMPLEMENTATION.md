# Overtime Management Implementation

## Overview
This implementation provides a comprehensive overtime management system with batch approval workflow.

## Components Created

### 1. Overtime Settings (Single DocType)
- **Location**: `hrmscustomization/doctype/overtime_settings/`
- **Purpose**: Central configuration for overtime rules
- **Key Fields**:
  - Daily Working Hours Threshold (default: 8 hours)
  - Weekly Working Hours Threshold (default: 48 hours)
  - Auto Calculate Overtime (checkbox)
  - Require Approval for OT (checkbox)
  - Minimum OT for Approval (default: 0.5 hours)
  - Daily Break Hours (default: 1 hour)
  - Minimum Normal OT (default: 0.25 hours / 15 minutes)
  - Minimum Holiday OT (default: 0.5 hours)
  - Minimum Special OT (default: 0.5 hours)

### 2. Overtime Approval Request (DocType)
- **Location**: `hrmscustomization/doctype/overtime_approval_request/`
- **Purpose**: Batch approval of overtime hours
- **Features**:
  - Date range selection
  - Department/Employee filtering
  - Bulk fetch of pending OT records
  - Approve/Reject workflow
  - Child table for OT details

### 3. Custom Fields Added

#### Attendance DocType:
- `custom_normal_ot`: Regular overtime hours
- `custom_holiday_ot`: Weekly holiday overtime
- `custom_special_ot`: Public holiday overtime
- `custom_ot_approved`: Approval status
- `custom_ot_approval_request`: Link to approval request
- `custom_calculated_ot_hours`: System calculated pending OT

#### Holiday DocType:
- `custom_public_holiday`: Checkbox to mark public holidays

#### Employee DocType:
- `custom_overtime_eligible`: Checkbox to enable/disable overtime for employee

### 4. Automation Scripts
- **File**: `hrmscustomization/overtime_calculation.py`
- **Functions**:
  - `calculate_overtime_on_attendance`: Auto-calculates OT on attendance submission
  - `validate_overtime_approval`: Prevents unauthorized OT modifications

## Workflow

### Step 1: Initial Setup
1. Navigate to **Overtime Settings**
2. Configure thresholds and automation preferences
3. Set up Holiday Lists following ERPNext priority:
   - **Shift Type Holiday List** (highest priority)
   - **Employee Holiday List** (medium priority)  
   - **Company Default Holiday List** (lowest priority)
4. Mark public holidays with `custom_public_holiday` checkbox
5. Enable `custom_overtime_eligible` for relevant employees

### Step 2: Attendance Submission
- When attendance is submitted with working hours > threshold:
  - **Effective Working Hours**: Attendance time - Break hours
  - System calculates OT based on:
    - Public Holiday → All effective hours as Special OT (if ≥ minimum special OT)
    - Weekly Holiday → All effective hours as Holiday OT (if ≥ minimum holiday OT)  
    - Regular Day → Hours above threshold as Normal OT (if ≥ minimum normal OT)
  - Values stored in `custom_calculated_ot_hours` (pending approval)
  - **Only eligible employees** (custom_overtime_eligible = 1) are processed

### Step 3: Batch Approval Process
1. Create new **Overtime Approval Request**
2. Select date range (e.g., weekly/monthly)
3. Click "Fetch Overtime Records" button
4. Review/adjust OT hours if needed
5. Approve or Reject with comments
6. Submit the request

### Step 4: Post-Approval
- Approved OT values are written to attendance records
- Values become available for salary processing
- Existing salary slip code fetches totals automatically

## Key Features

1. **Automatic Calculation**: OT calculated based on configurable thresholds
2. **Holiday Detection**: Differentiates between weekly offs and public holidays
3. **Batch Processing**: Approve multiple records at once
4. **Audit Trail**: Tracks approval requests and approvers
5. **Protection**: Approved OT cannot be modified without canceling approval
6. **Flexibility**: Manual adjustment allowed before approval

## Migration Steps

Run the following command to apply all changes:
```bash
bench --site all migrate
```

## Testing Steps

1. **Configure Settings**:
   - Go to Overtime Settings
   - Set daily threshold to 8 hours
   - Enable auto-calculation and approval requirement

2. **Mark Public Holidays**:
   - Edit Holiday List
   - Check "Public Holiday" for national holidays

3. **Submit Test Attendance**:
   - Create attendance with 10 working hours
   - Submit and verify OT calculation

4. **Approve Overtime**:
   - Create Overtime Approval Request
   - Fetch records for date range
   - Approve and submit

5. **Verify in Salary Slip**:
   - Process salary slip
   - Check if OT totals are fetched correctly

## Notes

- OT rates (1.5x, 2x, etc.) are handled in salary components, not in this module
- The system uses `frappe.db.set_value()` to update submitted attendance records
- All OT fields default to 0 to prevent null value issues
- The implementation is compatible with existing salary slip overtime fetching code
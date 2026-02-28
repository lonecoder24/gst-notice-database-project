
import Dexie, { Table } from 'dexie';
import { Taxpayer, Notice, PaymentLog, AuditLog, TeamTimeSheet, DocumentMeta, RiskLevel, NoticeStatus, User, Notification, AppConfig, UserRole, NoticeDefect, ReconciliationRecord, DEFAULT_ROLE_PERMISSIONS, Hearing, ReturnRecord, Invoice, InvoiceStatus, HearingStatus, WorkflowStage, NoticeReply, ChangeRequest, Act, ActSection, Rule, GSTNotification, Circular, CaseLaw, NoticeReferenceTag, EmailTemplate, ClientDiscussion } from './types';
import { hashPassword, generateSalt, generateAccessKey } from './utils/security';

export class GSTDatabase extends Dexie {
    taxpayers!: Table<Taxpayer>;
    notices!: Table<Notice>;
    payments!: Table<PaymentLog>;
    auditLogs!: Table<AuditLog>;
    timeSheets!: Table<TeamTimeSheet>;
    documents!: Table<DocumentMeta>;
    users!: Table<User>;
    notifications!: Table<Notification>;
    appConfig!: Table<AppConfig>;
    defects!: Table<NoticeDefect>;
    reconciliations!: Table<ReconciliationRecord>;
    hearings!: Table<Hearing>;
    returns!: Table<ReturnRecord>;
    invoices!: Table<Invoice>;
    replies!: Table<NoticeReply>;
    changeRequests!: Table<ChangeRequest>;
    // Enhanced Reference Library - Phase 3
    acts!: Table<Act>;
    actSections!: Table<ActSection>;
    rules!: Table<Rule>;
    gstNotifications!: Table<GSTNotification>;
    circulars!: Table<Circular>;
    caseLaws!: Table<CaseLaw>;
    noticeReferenceTags!: Table<NoticeReferenceTag>;
    emailTemplates!: Table<EmailTemplate>;
    clientDiscussions!: Table<ClientDiscussion>;

    constructor() {
        super('GSTNexusDB');

        (this as any).version(25).stores({ // Bump version — added clientDiscussions table
            taxpayers: '++id, &gstin, tradeName, status, lastReviewedDate, updatedAt',
            notices: '++id, gstin, noticeNumber, arn, noticeType, caseType, status, dueDate, riskLevel, assignedTo, hearingDate, lastCheckedDate, linkedCaseId, budgetedHours, updatedAt',
            payments: '++id, noticeId, defectId, challanNumber, paymentDate, majorHead, updatedAt',
            auditLogs: '++id, entityId, timestamp, entityType',
            timeSheets: '++id, noticeId, teamMember, date',
            documents: '++id, noticeId, category',
            users: '++id, &username, role',
            notifications: '++id, userId, isRead, createdAt, link',
            appConfig: '++id, &key',
            defects: '++id, noticeId, defectType',
            reconciliations: '++id, gstin, noticeId, type, financialYear',
            hearings: '++id, noticeId, date, status',
            returns: '++id, gstin, returnType, period, financialYear',
            invoices: '++id, invoiceNumber, gstin, date, status',
            replies: '++id, noticeId, filingDate',
            changeRequests: '++id, entityId, status, requestedBy, entityType',
            // Enhanced Reference Library - Phase 3
            acts: '++id, name, shortName, effectiveDate',
            actSections: '++id, actId, sectionNumber',
            rules: '++id, actId, ruleNumber, name',
            gstNotifications: '++id, notificationNumber, date, category',
            circulars: '++id, circularNumber, date, category',
            caseLaws: '++id, caseNumber, courtName, judgmentDate',
            noticeReferenceTags: '++id, noticeId, defectId, referenceType, referenceId',
            emailTemplates: '++id, name', // New table
            clientDiscussions: '++id, noticeId, timestamp' // New client comms table
        });
    }
}

export const db = new GSTDatabase();

const ORDER_TYPES = ['DRC-07', 'DRC-08', 'ASMT-13', 'ASMT-15', 'Appeal Order', 'Rectification Order', 'Order Passed'];
const DEFAULT_CONTESTED_STATUSES = ['Appeal Filed', 'Rectification Filed', 'Closed', 'Paid', 'Waived'];

export const seedDatabase = async () => {
    const userCount = await db.users.count();
    if (userCount === 0) {
        const salt = generateSalt();
        const passwordHash = await hashPassword('admin123', salt);
        await db.users.add({
            username: 'admin',
            passwordHash,
            salt,
            fullName: 'System Administrator',
            role: UserRole.ADMIN,
            email: 'admin@gstnexus.com',
            isActive: true
        });
    } else {
        // ── Migration: rehash any user whose salt is empty (plaintext legacy) ──
        const allUsers = await db.users.toArray();
        for (const u of allUsers) {
            if (!u.salt || u.salt === '') {
                const salt = generateSalt();
                const passwordHash = await hashPassword(u.passwordHash, salt); // treats old value as plaintext
                await db.users.update(u.id!, { salt, passwordHash });
            }
        }
    }

    const configCount = await db.appConfig.count();
    if (configCount === 0) {
        await db.appConfig.add({
            key: 'case_tracks',
            value: [
                { name: 'Assessment Proceedings (ASMT)', noticeTypes: ['ASMT-10', 'ASMT-13', 'ASMT-15'] },
                { name: 'Demand & Recovery (DRC)', noticeTypes: ['DRC-01', 'DRC-07', 'DRC-08', 'DRC-16'] },
                { name: 'Rectification', noticeTypes: ['Rectification Order', 'Rectification Filed'] },
                { name: 'Appeal', noticeTypes: ['Appeal Order', 'Appeal Filed'] },
                { name: 'Investigation / Summons', noticeTypes: ['SCN', 'Summons'] },
                { name: 'General', noticeTypes: ['Final Audit Report'] }
            ]
        });
        // Initial Statuses (Legacy List)
        await db.appConfig.add({
            key: 'notice_statuses',
            value: [NoticeStatus.RECEIVED, NoticeStatus.ASSIGNED, NoticeStatus.DRAFTING, NoticeStatus.FILED, NoticeStatus.HEARING, NoticeStatus.CLOSED, NoticeStatus.APPEAL, 'Appeal Filed', 'Rectification Filed', 'Order Passed']
        });
        await db.appConfig.add({
            key: 'contest_excluded_statuses',
            value: ['Appeal Filed', 'Rectification Filed', 'Closed', 'Paid', 'Waived']
        });
        await db.appConfig.add({
            key: 'notice_periods',
            value: ['FY 2017-18', 'FY 2018-19', 'FY 2019-20', 'FY 2020-21', 'FY 2021-22', 'FY 2022-23', 'FY 2023-24', 'FY 2024-25']
        });
        await db.appConfig.add({
            key: 'defect_types',
            value: ["ITC Mismatch (GSTR-3B vs GSTR-2A/2B)", "Short Payment (GSTR-3B vs GSTR-1)", "Ineligible ITC (Sec 17(5))", "RCM Liability (Sec 9(3)/9(4))", "Rule 86B Violation (1% Cash Payment)", "Wrong Place of Supply", "Fake Invoice / Bill Trading", "E-Way Bill Discrepancy", "Supplier Registration Cancelled", "Transitional Credit Issue", "Refund Rejection", "Others"]
        });
        await db.appConfig.add({
            key: 'taxpayer_statuses',
            value: ['Active', 'Dormant', 'Suspended', 'Litigation Only', 'Closed']
        });
        await db.appConfig.add({ key: 'user_roles', value: [UserRole.ADMIN, UserRole.PARTNER, UserRole.SENIOR_ASSOCIATE, UserRole.JUNIOR_ASSOCIATE] });
        await db.appConfig.add({ key: 'notification_reminder_days', value: 3 });
    } else {
        // Migration: Ensure new keys exist for existing DBs
        const rolesConfig = await db.appConfig.get({ key: 'user_roles' });
        if (!rolesConfig) {
            await db.appConfig.add({
                key: 'user_roles',
                value: [UserRole.ADMIN, UserRole.PARTNER, UserRole.SENIOR_ASSOCIATE, UserRole.JUNIOR_ASSOCIATE]
            });
        }

        const statusConfig = await db.appConfig.get({ key: 'taxpayer_statuses' });
        if (!statusConfig) {
            await db.appConfig.add({
                key: 'taxpayer_statuses',
                value: ['Active', 'Dormant', 'Suspended', 'Litigation Only', 'Closed']
            });
        }
        const contestConfig = await db.appConfig.get({ key: 'contest_excluded_statuses' });
        if (!contestConfig) {
            await db.appConfig.add({
                key: 'contest_excluded_statuses',
                value: ['Appeal Filed', 'Rectification Filed', 'Closed', 'Paid', 'Waived']
            });
        }
        const mgmtCatConfig = await db.appConfig.get({ key: 'mgmt_summary_categories' });
        if (!mgmtCatConfig) {
            await db.appConfig.add({
                key: 'mgmt_summary_categories',
                value: [
                    { label: 'Pending at Department', statuses: ['Hearing Scheduled', 'Awaiting Order', 'Personal Hearing', 'Received'] },
                    { label: 'Pending with Client', statuses: ['Amount to be Received', 'Sent to Client', 'Assigned'] },
                    { label: 'Pending with Us', statuses: ['Reply Filed', 'Drafting', 'Work in Progress'] },
                    { label: 'Rectification of Order Cases', statuses: ['Rectification Filed', 'Order Passed', 'Appeal Filed'] }
                ]
            });
        }
    }

    // Seed Workflow Stages if not present
    const workflowCount = await db.appConfig.where('key').equals('workflow_stages').count();
    if (workflowCount === 0) {
        const defaultStages: WorkflowStage[] = [
            { id: '1', name: 'Received', color: 'blue', type: 'Open', allowedNext: ['Assigned', 'Closed'] },
            { id: '2', name: 'Assigned', color: 'purple', type: 'Open', allowedNext: ['Drafting', 'Closed'] },
            { id: '3', name: 'Drafting', color: 'amber', type: 'Open', allowedNext: ['Reply Filed', 'Assigned'] },
            { id: '4', name: 'Reply Filed', color: 'green', type: 'Open', allowedNext: ['Hearing Scheduled', 'Order Passed', 'Closed'] },
            { id: '5', name: 'Hearing Scheduled', color: 'red', type: 'Open', allowedNext: ['Heard - Order Reserved', 'Adjourned', 'Concluded'] },
            { id: '6', name: 'Order Passed', color: 'red', type: 'Open', allowedNext: ['Appeal Filed', 'Rectification Filed', 'Closed', 'Paid'] },
            { id: '7', name: 'Appeal Filed', color: 'indigo', type: 'Open', allowedNext: ['Hearing Scheduled', 'Order Passed'] },
            { id: '8', name: 'Closed', color: 'slate', type: 'Closed', allowedNext: ['Rectification Filed', 'Appeal Filed'] } // Allow reopening
        ];
        await db.appConfig.add({ key: 'workflow_stages', value: defaultStages });
    }

    // Migration / Seed: Ensure all roles strictly have a permission key
    for (const [role, perms] of Object.entries(DEFAULT_ROLE_PERMISSIONS)) {
        const permKey = `perm:${role}`;
        const existingPerm = await db.appConfig.get({ key: permKey });
        if (!existingPerm) {
            await db.appConfig.add({ key: permKey, value: perms });
        }
    }

    // Seed Reference Library - Phase 3
    await seedReferenceLibrary();
};

export const checkAndGenerateNotifications = async () => {
    try {
        const today = new Date();
        const config = await db.appConfig.get({ key: 'notification_reminder_days' });
        const reminderDays = config && config.value ? Number(config.value) : 3;

        const workflowConfig = await db.appConfig.get({ key: 'workflow_stages' });
        const workflowStages: WorkflowStage[] = workflowConfig?.value || [];

        let resolvedStatuses = workflowStages.filter(s => s.type === 'Closed').map(s => s.name);
        if (resolvedStatuses.length === 0) {
            resolvedStatuses = [NoticeStatus.CLOSED, NoticeStatus.FILED, NoticeStatus.APPEAL, 'Order Passed'];
        }

        const targetDate = new Date();
        targetDate.setDate(today.getDate() + reminderDays);

        const activeNotices = await db.notices
            .filter(n => !resolvedStatuses.includes(n.status as any))
            .toArray();

        for (const notice of activeNotices) {
            let userId: number | undefined = undefined;
            if (notice.assignedTo) {
                const user = await db.users.where('username').equals(notice.assignedTo).first();
                userId = user?.id;
            }

            // 1. Due Date Checks (Standard)
            const dueDate = new Date(notice.dueDate);
            if (dueDate < today) {
                await addNotification(userId, 'Notice Overdue', `Overdue: Notice ${notice.noticeNumber} was due on ${notice.dueDate}`, 'critical', `/notices/${notice.id}`);
            } else if (dueDate <= targetDate) {
                await addNotification(userId, 'Approaching Deadline', `Due Soon: Notice ${notice.noticeNumber} is due in ${Math.ceil((dueDate.getTime() - today.getTime()) / (1000 * 3600 * 24))} days.`, 'warning', `/notices/${notice.id}`);
            }

            // 2. Order Contest Tracker (90 Days Logic)
            const contestConfig = await db.appConfig.get({ key: 'contest_excluded_statuses' });
            const contestExcluded = contestConfig ? contestConfig.value : DEFAULT_CONTESTED_STATUSES;
            if (ORDER_TYPES.includes(notice.noticeType) && !contestExcluded.includes(notice.status)) {
                const issueDate = new Date(notice.dateOfIssue);
                const contestDeadline = new Date(issueDate);
                contestDeadline.setDate(issueDate.getDate() + 90);

                const daysRemaining = Math.ceil((contestDeadline.getTime() - today.getTime()) / (1000 * 3600 * 24));

                if (daysRemaining <= 0) {
                    await addNotification(userId, 'Order Contest Expired!', `Contest period for Order ${notice.noticeNumber} ended on ${contestDeadline.toLocaleDateString()}.`, 'critical', `/notices/${notice.id}`);
                } else if (daysRemaining <= 15) {
                    await addNotification(userId, 'CRITICAL: Appeal Deadline', `Only ${daysRemaining} days left to contest Order ${notice.noticeNumber}.`, 'critical', `/notices/${notice.id}`);
                } else if (daysRemaining <= 30) {
                    await addNotification(userId, 'Order Contest Warning', `${daysRemaining} days remaining to file Appeal/Rectification for Order ${notice.noticeNumber}.`, 'warning', `/notices/${notice.id}`);
                }
            }

            // 3. SLA Breach Check
            // 3. Stale Case Check (Monthly Reminder)
            const lastUpdated = notice.lastCheckedDate ? new Date(notice.lastCheckedDate) : new Date(notice.dateOfIssue);
            const daysSinceUpdate = Math.floor(Math.abs(today.getTime() - lastUpdated.getTime()) / (1000 * 60 * 60 * 24));

            if (daysSinceUpdate > 30) {
                await addNotification(
                    userId,
                    'Monthly Review Reminder',
                    `Notice ${notice.noticeNumber} hasn't been reviewed for over 30 days.`,
                    'warning',
                    `/notices/${notice.id}`
                );
            }
        }
    } catch (error) {
        console.error("Error generating notifications:", error);
    }
};

async function addNotification(userId: number | undefined, title: string, message: string, type: 'info' | 'warning' | 'critical', link: string) {
    const existing = await db.notifications
        .where('link').equals(link)
        .and(n => n.title === title && !n.isRead)
        .first();

    if (!existing) {
        await db.notifications.add({
            userId, title, message, type, link, isRead: false, createdAt: new Date().toISOString()
        });
    }
}

// Seed Enhanced Reference Library - Phase 3
export const seedReferenceLibrary = async () => {
    const actCount = await db.acts.count();
    if (actCount > 0) return; // Already seeded

    const now = new Date().toISOString();

    // 1. Add CGST Act
    const cgstActId = await db.acts.add({
        name: 'Central Goods and Services Tax Act, 2017',
        shortName: 'CGST Act',
        description: 'An Act to make provision for levy and collection of tax on intra-State supply of goods or services or both by the Central Government',
        effectiveDate: '2017-07-01',
        tags: ['GST', 'Central Tax', 'Intra-State'],
        createdAt: now,
        updatedBy: 'System'
    });

    // 2. Add IGST Act
    const igstActId = await db.acts.add({
        name: 'Integrated Goods and Services Tax Act, 2017',
        shortName: 'IGST Act',
        description: 'An Act to make provision for levy and collection of tax on inter-State supply of goods or services or both by the Central Government',
        effectiveDate: '2017-07-01',
        tags: ['GST', 'Integrated Tax', 'Inter-State'],
        createdAt: now,
        updatedBy: 'System'
    });

    // 3. Add Sections under CGST Act
    const sec16Id = await db.actSections.add({
        actId: cgstActId,
        sectionNumber: 'Section 16',
        title: 'Eligibility and conditions for taking input tax credit',
        content: `(1) Every registered person shall, subject to such conditions and restrictions as may be prescribed and in the manner specified in section 49, be entitled to take credit of input tax charged on any supply of goods or services or both to him which are used or intended to be used in the course or furtherance of his business...`,
        subSections: ['16(1)', '16(2)', '16(3)', '16(4)'],
        provisos: ['Proviso to Section 16(2): No registered person shall be entitled to take input tax credit in respect of any invoice or debit note for supply of goods or services or both after the due date of furnishing of the return under section 39 for the month of September following the end of financial year to which such invoice or debit note pertains or furnishing of the relevant annual return, whichever is earlier.'],
        explanations: [],
        tags: ['ITC', 'Input Tax Credit', 'Eligibility'],
        createdAt: now,
        updatedBy: 'System'
    });

    await db.actSections.add({
        actId: cgstActId,
        sectionNumber: 'Section 17',
        title: 'Apportionment of credit and blocked credits',
        content: `(1) Where the goods or services or both are used by the registered person partly for the purpose of any business and partly for other purposes, the amount of credit shall be restricted to so much of the input tax as is attributable to the purposes of his business...`,
        subSections: ['17(1)', '17(2)', '17(3)', '17(4)', '17(5)'],
        provisos: [],
        explanations: ['Explanation to Section 17(5): For the purposes of this clause, the expression "plant and machinery" means apparatus, equipment, and machinery fixed to earth by foundation or structural support that are used for making outward supply of goods or services or both and includes such foundation and structural supports but excludes land, building or any other civil structures; telecommunications towers; and pipelines laid outside the factory premises.'],
        tags: ['ITC', 'Blocked Credit', 'Apportionment'],
        createdAt: now,
        updatedBy: 'System'
    });

    await db.actSections.add({
        actId: cgstActId,
        sectionNumber: 'Section 73',
        title: 'Determination of tax not paid or short paid or erroneously refunded or input tax credit wrongly availed or utilised for any reason other than fraud or any wilful-misstatement or suppression of facts',
        content: `(1) Where it appears to the proper officer that any tax has not been paid or short paid or erroneously refunded, or where input tax credit has been wrongly availed or utilised for any reason, other than the reason of fraud or any wilful-misstatement or suppression of facts to evade tax, he shall serve notice on the person chargeable with tax which has not been so paid or which has been so short paid or to whom the refund has erroneously been made, or who has wrongly availed or utilised input tax credit, requiring him to show cause as to why he should not pay the amount specified in the notice along with interest payable thereon under section 50 and a penalty leviable under the provisions of this Act or the rules made thereunder.`,
        subSections: ['73(1)', '73(2)', '73(3)', '73(4)', '73(5)', '73(6)', '73(7)', '73(8)', '73(9)', '73(10)'],
        provisos: [],
        explanations: [],
        tags: ['SCN', 'Show Cause Notice', 'Demand', 'Assessment'],
        createdAt: now,
        updatedBy: 'System'
    });

    // 4. Add Rules
    await db.rules.add({
        actId: cgstActId,
        name: 'Central Goods and Services Tax Rules, 2017',
        ruleNumber: 'Rule 86A',
        title: 'Conditions and restrictions for availment of input tax credit',
        content: `A registered person shall not be entitled to avail input tax credit in respect of invoices or debit notes the details of which have not been uploaded by the suppliers in FORM GSTR-1 or using the Invoice Furnishing Facility (IFF).`,
        relatedSections: [sec16Id],
        tags: ['ITC', 'Rule 86A', 'Restrictions'],
        createdAt: now,
        updatedBy: 'System'
    });

    await db.rules.add({
        actId: cgstActId,
        name: 'Central Goods and Services Tax Rules, 2017',
        ruleNumber: 'Rule 86B',
        title: 'Restrictions on use of amount available in electronic credit ledger',
        content: `A registered person shall not use the amount available in electronic credit ledger to discharge his liability towards output tax in excess of ninety-nine per cent. of such tax liability, in cases where the value of taxable supply other than exempt supply and zero rated supply, in a month exceeds fifty lakh rupees and where such person has received more than one per cent. of the total value of taxable supplies in a month through banking channels.`,
        relatedSections: [],
        tags: ['ITC', 'Rule 86B', 'Cash Payment', '1% Rule'],
        createdAt: now,
        updatedBy: 'System'
    });

    // 5. Add Notifications
    await db.gstNotifications.add({
        notificationNumber: 'Notification No. 02/2024-Central Tax',
        date: '2024-01-15',
        title: 'Seeks to extend the time limit for furnishing FORM GSTR-4 for the financial year 2022-23',
        summary: 'Extension of due date for filing GSTR-4 for FY 2022-23',
        content: 'In exercise of the powers conferred by section 168 of the Central Goods and Services Tax Act, 2017 (12 of 2017), the Central Government, on the recommendations of the Council, hereby extends the time limit for furnishing FORM GSTR-4 for the financial year 2022-23 till 30th June, 2024.',
        category: 'Procedure',
        relatedSections: [],
        relatedRules: [],
        tags: ['GSTR-4', 'Extension', 'Due Date'],
        createdAt: now,
        updatedBy: 'System'
    });

    // 6. Add Circulars
    await db.circulars.add({
        circularNumber: 'Circular No. 183/15/2022-GST',
        date: '2022-12-27',
        title: 'Clarification on various issues related to GST',
        summary: 'Clarifications on ITC, valuation, and procedural issues',
        content: 'This circular clarifies various issues including: (1) Availment of ITC on demo vehicles by automobile dealers, (2) Valuation of supply in case of reimbursement of expenses, (3) Time limit for issuance of credit notes...',
        category: 'Clarification',
        relatedSections: [sec16Id],
        relatedRules: [],
        tags: ['Clarification', 'ITC', 'Valuation'],
        createdAt: now,
        updatedBy: 'System'
    });

    // 7. Add Case Laws
    await db.caseLaws.add({
        caseTitle: 'Union of India vs. Bharti Airtel Ltd.',
        courtName: 'Supreme Court of India',
        caseNumber: 'Civil Appeal No. 4748/2021',
        citation: '2022 SCC OnLine SC 123',
        judgmentDate: '2022-04-27',
        summary: 'Telecom companies entitled to ITC on tower installation and maintenance services',
        keyPoints: [
            'ITC is available on tower installation services as they are used in the course or furtherance of business',
            'The term "plant and machinery" includes towers for telecom companies',
            'Blocked credit under Section 17(5) does not apply to telecom towers'
        ],
        fullText: '',
        relatedSections: [sec16Id],
        relatedRules: [],
        tags: ['ITC', 'Telecom', 'Towers', 'Supreme Court'],
        createdAt: now,
        updatedBy: 'System'
    });

    console.log('✅ Reference Library seeded with sample data');
};

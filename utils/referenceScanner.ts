export interface ScannedReference {
    type: 'section' | 'rule' | 'notification' | 'circular';
    value: string; // The detected number/id string
    originalText: string;
    index: number;
}

export const scanTextForReferences = (text: string): ScannedReference[] => {
    const references: ScannedReference[] = [];
    if (!text) return references;

    // Regex Patterns
    // Captures "Section 16", "Section 16(2)", "Section 16(2)(c)"
    const sectionRegex = /Section\s+(\d+(?:\(\d+\))?(?:\([a-z]\))?)/gi;

    // Captures "Rule 86", "Rule 86A"
    const ruleRegex = /Rule\s+(\d+[A-Z]?)/gi;

    // Captures "Notification No. 12/2017", "Notification 12/2017-Central Tax"
    const notifRegex = /Notification\s+(?:No\.?\s+)?([\w\/-]+)/gi;

    // Captures "Circular No. 183/15/2022"
    const circularRegex = /Circular\s+(?:No\.?\s+)?([\w\/-]+)/gi;

    let match;

    // Scan Sections
    while ((match = sectionRegex.exec(text)) !== null) {
        references.push({ type: 'section', value: match[1], originalText: match[0], index: match.index });
    }

    // Scan Rules
    while ((match = ruleRegex.exec(text)) !== null) {
        references.push({ type: 'rule', value: match[1], originalText: match[0], index: match.index });
    }

    // Scan Notifications
    while ((match = notifRegex.exec(text)) !== null) {
        references.push({ type: 'notification', value: match[1], originalText: match[0], index: match.index });
    }

    // Scan Circulars
    while ((match = circularRegex.exec(text)) !== null) {
        references.push({ type: 'circular', value: match[1], originalText: match[0], index: match.index });
    }

    return references.sort((a, b) => a.index - b.index);
};

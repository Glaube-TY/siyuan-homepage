interface TaskRowMetadata {
    startDate: string;
    deadline: string;
    priority: string;
}

export function resolveTaskRowPresentation(
    title: string,
    metadata: TaskRowMetadata,
    completed: boolean,
    today: string,
) {
    const titleWithoutSchedule = title.replace(/\s*[📅⌛]\uFE0F?\s*\d{4}-\d{2}-\d{2}\b/gu, "").trim();
    const trailingPriority = /\s+([!！]{2,})\s*$/u.exec(titleWithoutSchedule);
    const priority = (metadata.priority.match(/[❗!！]/gu) ?? []).length || trailingPriority?.[1].length || 0;
    const deadline = metadata.deadline.trim();
    const displayTitle = trailingPriority ? titleWithoutSchedule.slice(0, trailingPriority.index) : titleWithoutSchedule;
    return {
        title: metadata.priority ? displayTitle.replace(/\s*❗+\uFE0F?/gu, "").trim() : displayTitle.trim(),
        startDate: metadata.startDate,
        deadline,
        priority,
        overdue: !completed && /^\d{4}-\d{2}-\d{2}$/.test(deadline) && deadline < today,
    };
}

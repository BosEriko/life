"use client";

import { MoreOptions } from "@/components/more-options";
import { AppModal } from "@/components/app-modal";

import { useState } from "react";
import { App, Button, Checkbox, DatePicker, Flex, Form, Input, Segmented, Select, TimePicker, Typography } from "antd";
import { DeleteOutlined, ExportOutlined, LinkOutlined, PlusOutlined } from "@ant-design/icons";
import dayjs from "dayjs";
import { useAuth } from "@/components/auth-provider";
import { todoListId, isKnownList, fixedListOptions, ACTIVE_TODO_DATE, TODO_PRIORITIES, normalizeLinkUrl, todoLink, todoValidation, type Todo, type TodoList } from "@/lib/todos";
import { saveTodo } from "@/models/users/todos";
import { RichTextEditor, plainTextToHtml } from "@/components/rich-text-editor";

export function TodoEditor({ initial, lists, listId, onClose }: {
  initial: Todo | null;
  lists: TodoList[];
  listId: string;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const { message } = App.useApp();
  const [draft, setDraft] = useState<Todo>(() => initial ?? {
    id: "", date: ACTIVE_TODO_DATE, title: "", description: "",
    listId: listId !== "inbox" && isKnownList(listId, lists) ? listId : null,
    priority: "none", status: "todo", dueDate: null, dueTime: null,
    subtasks: {}, createdAt: new Date().toISOString(), updatedAt: "", completedAt: null,
  });
  const [subtaskTitle, setSubtaskTitle] = useState("");
  const [linkText, setLinkText] = useState(() => (initial ? todoLink(initial) ?? "" : ""));
  const normalizedLink = linkText.trim() ? normalizeLinkUrl(linkText) : null;
  const linkInvalid = !!linkText.trim() && !normalizedLink;
  const patch = (next: Partial<Todo>) => setDraft((current) => ({ ...current, ...next }));
  const validation = todoValidation(draft);
  const subtaskCount = Object.keys(draft.subtasks).length;

  function addSubtask() {
    if (!subtaskTitle.trim() || Object.keys(draft.subtasks).length >= 50) return;
    const id = crypto.randomUUID();
    patch({ subtasks: { ...draft.subtasks, [id]: { id, title: subtaskTitle.trim(), done: false } } });
    setSubtaskTitle("");
  }

  function submit() {
    if (!user || validation || linkInvalid) return;
    const now = new Date();
    const rest: Todo & { links?: unknown } = { ...draft };
    delete rest.links;
    saveTodo(user.uid, {
      ...rest,
      link: normalizedLink,
      id: draft.id || crypto.randomUUID(),
      date: draft.status === "done" ? draft.completedAt ? draft.date : dayjs(now).format("YYYY-MM-DD") : ACTIVE_TODO_DATE,
      completedAt: draft.status === "done" ? draft.completedAt ?? now.toISOString() : null,
    }).catch(() => message.error("Could not save to-do."));
    onClose();
    message.success(navigator.onLine ? "To-do saved" : "Saved offline · will sync");
  }

  return (
    <AppModal open centered title={initial ? "Edit to-do" : "Add to-do"} onCancel={onClose} footer={null}>
      <Form layout="vertical" onFinish={submit}>
        <Form.Item label="Title" required style={{ marginBottom: 16 }}>
          <Input aria-label="To-do title" autoFocus maxLength={120} showCount placeholder="What needs to get done?" value={draft.title} onChange={(event) => patch({ title: event.target.value })} />
        </Form.Item>
        <Form.Item label="Description" style={{ marginBottom: 16 }}>
          <RichTextEditor ariaLabel="To-do description" initialHtml={initial ? initial.descriptionHtml || plainTextToHtml(initial.description) : ""} placeholder="Details, context, or a helpful link" onChange={(html, text) => patch({ descriptionHtml: html, description: text })} />
        </Form.Item>
        <Flex gap={12} wrap style={{ rowGap: 0 }}>
          <Form.Item label="List" style={{ flex: 1, minWidth: 120, marginBottom: 16 }}>
            <Select aria-label="To-do list" value={todoListId(draft, lists)} options={fixedListOptions(lists)} onChange={(value) => patch({ listId: value === "inbox" ? null : value })} />
          </Form.Item>
          <Form.Item label="Priority" style={{ flex: 1, minWidth: 120, marginBottom: 16 }}>
            <Select aria-label="To-do priority" value={draft.priority} options={TODO_PRIORITIES.map((value) => ({ value, label: value === "none" ? "No priority" : `${value[0].toUpperCase()}${value.slice(1)}` }))} onChange={(priority) => patch({ priority })} />
          </Form.Item>
        </Flex>
        <Flex gap={12} wrap style={{ rowGap: 0 }}>
          <Form.Item label="Due date" style={{ flex: 1, minWidth: 140, marginBottom: 16 }}>
            <DatePicker aria-label="To-do due date" inputReadOnly value={draft.dueDate ? dayjs(draft.dueDate) : null} onChange={(date) => patch({ dueDate: date?.format("YYYY-MM-DD") ?? null, dueTime: date ? draft.dueTime : null })} style={{ width: "100%" }} />
          </Form.Item>
          <Form.Item label="Time (optional)" style={{ marginBottom: 16 }}>
            <TimePicker aria-label="To-do due time" disabled={!draft.dueDate} format="HH:mm" needConfirm={false} value={draft.dueDate && draft.dueTime ? dayjs(`${draft.dueDate}T${draft.dueTime}`) : null} onChange={(time) => patch({ dueTime: time?.format("HH:mm") ?? null })} style={{ width: 120 }} />
          </Form.Item>
        </Flex>
        <MoreOptions summary={[
          draft.status === "doing" ? "In progress" : draft.status === "done" && "Completed",
          subtaskCount > 0 && `${subtaskCount} ${subtaskCount === 1 ? "subtask" : "subtasks"}`,
          linkInvalid ? "Check the link" : !!normalizedLink && "Has a link",
        ]}>
          <Form.Item label="Status" style={{ marginBottom: 0 }}>
            <Segmented block aria-label="To-do status" value={draft.status} options={[{ value: "todo", label: "To do" }, { value: "doing", label: "In progress" }, ...(initial?.status === "done" ? [{ value: "done", label: "Completed" }] : [])]} onChange={(status) => patch({ status: status as Todo["status"] })} />
          </Form.Item>
          <Form.Item label="Subtasks" style={{ marginBottom: 0 }}>
            <Flex vertical gap={8}>
              {Object.values(draft.subtasks).map((subtask) => (
                <Flex key={subtask.id} gap={8} align="center">
                  <Checkbox aria-label={`Complete subtask ${subtask.title}`} checked={subtask.done} onChange={(event) => patch({ subtasks: { ...draft.subtasks, [subtask.id]: { ...subtask, done: event.target.checked } } })} />
                  <Input aria-label="Subtask title" value={subtask.title} maxLength={120} onChange={(event) => patch({ subtasks: { ...draft.subtasks, [subtask.id]: { ...subtask, title: event.target.value } } })} style={{ minWidth: 0 }} />
                  <Button type="text" danger aria-label={`Remove subtask ${subtask.title}`} icon={<DeleteOutlined />} onClick={() => patch({ subtasks: Object.fromEntries(Object.entries(draft.subtasks).filter(([id]) => id !== subtask.id)) })} />
                </Flex>
              ))}
              <Flex gap={8}>
                <Input aria-label="New subtask" placeholder="Add a small step" maxLength={120} value={subtaskTitle} onChange={(event) => setSubtaskTitle(event.target.value)} onPressEnter={(event) => { event.preventDefault(); addSubtask(); }} style={{ minWidth: 0 }} />
                <Button aria-label="Add subtask" icon={<PlusOutlined />} disabled={!subtaskTitle.trim() || Object.keys(draft.subtasks).length >= 50} onClick={addSubtask} />
              </Flex>
            </Flex>
          </Form.Item>
          <Form.Item label="Link" style={{ marginBottom: 0 }} help={linkInvalid ? "Enter a web address like example.com or https://example.com." : undefined} validateStatus={linkInvalid ? "error" : undefined}>
            <Flex gap={8}>
              <Input aria-label="To-do link" placeholder="Paste a link (optional)" prefix={<LinkOutlined />} value={linkText} allowClear onChange={(event) => setLinkText(event.target.value)} style={{ minWidth: 0 }} />
              {normalizedLink && <Button aria-label="Open link" href={normalizedLink} target="_blank" rel="noopener noreferrer" icon={<ExportOutlined />} />}
            </Flex>
          </Form.Item>
        </MoreOptions>
        {validation && draft.title.trim() && <Typography.Paragraph type="danger" style={{ margin: "12px 0 0" }}>{validation}</Typography.Paragraph>}
        <Button type="primary" htmlType="submit" block style={{ marginTop: 16 }} disabled={!!validation || linkInvalid}>{initial ? "Save changes" : "Add to-do"}</Button>
      </Form>
    </AppModal>
  );
}

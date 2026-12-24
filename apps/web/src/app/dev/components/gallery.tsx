"use client";

import {
  Alert, Avatar, Button, Card, CardTitle, Checkbox, Dialog, EmptyState, Field, Input, Menu, MenuItem, PageHeader, PasswordInput, Select, Sheet,
  Skeleton, StatusPill, Switch, Table, Tabs, TabsContent, TabsList, TabsTrigger, Td, Textarea, Th,
} from "@clinic-os/ui";
import { useState } from "react";

export function Gallery() {
  const [dark, setDark] = useState(false);
  return (
    <div data-theme={dark ? "dark" : undefined} className="bg-canvas text-ink">
      <main className="mx-auto grid max-w-5xl gap-6 px-4 py-8">
        <PageHeader title="Components" description="Developer reference. Sample content only." actions={<Switch label="Dark" checked={dark} onCheckedChange={setDark} />} />
        <div className="grid gap-6 md:grid-cols-2">
          <Card className="grid content-start gap-5">
            <CardTitle>Actions</CardTitle>
            <div className="flex flex-wrap gap-3">
              <Button>Primary</Button>
              <Button variant="secondary">Secondary</Button>
              <Button variant="quiet">Quiet</Button>
              <Button variant="destructive">Destructive</Button>
              <Button pending>Pending</Button>
              <Button disabled>Disabled</Button>
            </div>
            <div className="flex flex-wrap gap-3">
              <Dialog trigger={<Button variant="secondary">Open dialog</Button>} title="Dialog" description="One short decision." closeLabel="Close">
                <Button>Continue</Button>
              </Dialog>
              <Sheet trigger={<Button variant="secondary">Open sheet</Button>} title="Sheet" closeLabel="Close">
                <p>Details of a record.</p>
              </Sheet>
              <Menu trigger={<Button variant="secondary">Open menu</Button>}>
                <MenuItem>Edit</MenuItem>
                <MenuItem destructive>Remove</MenuItem>
              </Menu>
            </div>
            <Tabs defaultValue="a">
              <TabsList aria-label="Sample tabs">
                <TabsTrigger value="a">Overview</TabsTrigger>
                <TabsTrigger value="b">History</TabsTrigger>
              </TabsList>
              <TabsContent value="a">Overview content</TabsContent>
              <TabsContent value="b">History content</TabsContent>
            </Tabs>
          </Card>
          <Card className="grid content-start gap-5">
            <CardTitle>Fields</CardTitle>
            <Field label="Text" hint="A hint"><Input placeholder="Placeholder" /></Field>
            <Field label="With error" error="Explain how to fix it"><Input defaultValue="Wrong" /></Field>
            <Field label="Password"><PasswordInput showLabel="Show" hideLabel="Hide" autoComplete="off" /></Field>
            <Field label="Select"><Select><option>Jakarta</option><option>Bandung</option></Select></Field>
            <Field label="Long text"><Textarea defaultValue={"First line\nSecond line"} /></Field>
            <Checkbox label="Checkbox" defaultChecked />
            <Checkbox label="Fixed checkbox" hint="Says why it cannot be changed" defaultChecked disabled />
            <Switch label="Switch" defaultChecked />
          </Card>
        </div>
        <Card className="grid gap-4">
          <CardTitle>Data</CardTitle>
          <Table label="Sample appointments">
            <thead><tr><Th>Time</Th><Th>Customer</Th><Th>Status</Th><Th numeric>Price</Th></tr></thead>
            <tbody>
              {([["10.00", "Ayu Lestari", "good", "Confirmed"], ["10.30", "Dewi Anggraini", "info", "Checked-in"], ["11.15", "Rina Putri", "warning", "Pending"], ["12.00", "Sari Wulandari", "critical", "No-show"]] as const).map(([time, name, tone, status]) => (
                <tr key={time}>
                  <Td>{time}</Td>
                  <Td><span className="flex items-center gap-3"><Avatar name={name} />{name}</span></Td>
                  <Td><StatusPill tone={tone}>{status}</StatusPill></Td>
                  <Td numeric>Rp450.000</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
        <div className="grid gap-3 md:grid-cols-2">
          <Alert tone="good">Saved.</Alert><Alert tone="info">For your information.</Alert><Alert tone="warning">Needs attention.</Alert><Alert tone="critical">Something failed.</Alert>
        </div>
        <Card><EmptyState title="No customers yet" action={<Button variant="secondary">Add customer</Button>}>Customers appear here after their first booking.</EmptyState></Card>
        <Card className="grid gap-3"><Skeleton className="w-1/3" /><Skeleton /><Skeleton className="w-2/3" /></Card>
      </main>
    </div>
  );
}

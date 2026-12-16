import type { CSSProperties, ReactNode } from 'react'
import { Card, CardStack, DisclosureSection, FormGrid, FormRow, PanelHeader, ScreenNote } from '../components'
import { defaultFieldRegistry, renderRegisteredField } from './fields'
import type { FieldRegistry, RegistryFieldSpec } from './fields'
import { resolveIcon } from './iconRegistry'
import './framework.css'

/*
 * Declarative JSON layout engine ("building blocks" -> React tree).
 *
 * Allows screens, cards and settings tabs to be composed from compact JSON specs (`stack`, `grid`, `section`, `card`,
 * `disclosure`, `form`, `kv`, `note`, `slot`) with optional `when` visibility flags, `icon` names and `actionsSlot` hooks.
 */

interface NodeBase {
  /** Conditional visibility flag name (`"flag"` or `"!flag"`), evaluated against `JsonLayoutProps.flags`. */
  readonly when?: string
}

export type LayoutNode =
  | (NodeBase & { readonly kind: 'stack'; readonly children: readonly LayoutNode[] })
  | (NodeBase & { readonly kind: 'grid'; readonly columns?: number; readonly children: readonly LayoutNode[] })
  | (NodeBase & { readonly kind: 'section'; readonly title: string; readonly first?: boolean; readonly actionsSlot?: string; readonly children: readonly LayoutNode[] })
  | (NodeBase & { readonly kind: 'card'; readonly title: string; readonly icon?: string; readonly subhead?: string; readonly subheadSlot?: string; readonly help?: string; readonly actionsSlot?: string; readonly children: readonly LayoutNode[] })
  | (NodeBase & { readonly kind: 'disclosure'; readonly title: string; readonly defaultOpen?: boolean; readonly children: readonly LayoutNode[] })
  | (NodeBase & { readonly kind: 'note'; readonly text: string })
  | (NodeBase & { readonly kind: 'kv'; readonly rows: readonly { readonly label: string; readonly value: string; readonly note?: string }[] })
  | (NodeBase & { readonly kind: 'form'; readonly fields: readonly RegistryFieldSpec[]; readonly disabled?: boolean })
  | (NodeBase & { readonly kind: 'slot'; readonly id: string; readonly props?: Readonly<Record<string, unknown>> })

export type SlotRegistry = Readonly<Record<string, (props?: Readonly<Record<string, unknown>>) => ReactNode>>

export interface JsonLayoutProps {
  readonly nodes: readonly LayoutNode[]
  readonly values?: Readonly<Record<string, unknown>>
  readonly flags?: Readonly<Record<string, boolean>>
  readonly onChange?: (id: string, value: unknown) => void
  readonly fields?: FieldRegistry
  readonly slots?: SlotRegistry
  readonly disabled?: boolean
}

const isVisible = (when: string | undefined, flags: Readonly<Record<string, boolean>>): boolean => {
  if (!when) return true
  return when.startsWith('!') ? !flags[when.slice(1)] : Boolean(flags[when])
}

function RenderNode({ node, values, flags, onChange, fields, slots, disabled }: {
  node: LayoutNode
  values: Readonly<Record<string, unknown>>
  flags: Readonly<Record<string, boolean>>
  onChange?: (id: string, value: unknown) => void
  fields: FieldRegistry
  slots: SlotRegistry
  disabled: boolean
}): ReactNode {
  if (!isVisible(node.when, flags)) return null
  switch (node.kind) {
    case 'stack':
      return (
        <CardStack>
          {node.children.map((child, i) => (
            <RenderNode key={i} node={child} values={values} flags={flags} onChange={onChange} fields={fields} slots={slots} disabled={disabled} />
          ))}
        </CardStack>
      )
    case 'grid':
      return (
        <div className="ui-layout-grid" style={{ '--layout-cols': node.columns ?? 2 } as CSSProperties}>
          {node.children.map((child, i) => (
            <RenderNode key={i} node={child} values={values} flags={flags} onChange={onChange} fields={fields} slots={slots} disabled={disabled} />
          ))}
        </div>
      )
    case 'section':
      return (
        <>
          <PanelHeader className={node.first ? undefined : 'ui-page-section-head'} title={node.title}>
            {node.actionsSlot ? slots[node.actionsSlot]?.() : undefined}
          </PanelHeader>
          {node.children.map((child, i) => (
            <RenderNode key={i} node={child} values={values} flags={flags} onChange={onChange} fields={fields} slots={slots} disabled={disabled} />
          ))}
        </>
      )
    case 'card': {
      const Icon = node.icon ? resolveIcon(node.icon) : undefined
      return (
        <Card
          title={node.title}
          {...(Icon ? { icon: <Icon aria-hidden="true" /> } : {})}
          subhead={node.subheadSlot ? slots[node.subheadSlot]?.() : node.subhead}
          help={node.help}
          actions={node.actionsSlot ? slots[node.actionsSlot]?.() : undefined}
        >
          {node.children.map((child, i) => (
            <RenderNode key={i} node={child} values={values} flags={flags} onChange={onChange} fields={fields} slots={slots} disabled={disabled} />
          ))}
        </Card>
      )
    }
    case 'disclosure':
      return (
        <DisclosureSection label={node.title} defaultOpen={node.defaultOpen}>
          {node.children.map((child, i) => (
            <RenderNode key={i} node={child} values={values} flags={flags} onChange={onChange} fields={fields} slots={slots} disabled={disabled} />
          ))}
        </DisclosureSection>
      )
    case 'note':
      return <ScreenNote>{node.text}</ScreenNote>
    case 'kv':
      return (
        <FormGrid>
          {node.rows.map((row) => (
            <FormRow key={row.label} label={row.label} note={row.note}>
              <span className="ui-kv-value">{row.value}</span>
            </FormRow>
          ))}
        </FormGrid>
      )
    case 'form':
      return (
        <FormGrid>
          {node.fields.map((field) => (
            <FormRow key={field.id} label={`${field.label}${field.unit ? ` (${field.unit})` : ''}`} note={field.description}>
              {renderRegisteredField(fields, {
                field,
                value: values[field.id],
                disabled: disabled || Boolean(node.disabled),
                missing: false,
                onChange: (next) => onChange?.(field.id, next),
              })}
            </FormRow>
          ))}
        </FormGrid>
      )
    case 'slot': {
      const render = slots[node.id]
      return render ? render(node.props) : null
    }
  }
}

/** Renders a declarative JSON layout specification using `@ui/components`, `FieldRegistry` and optional `SlotRegistry`. */
export function JsonLayoutRenderer({ nodes, values = {}, flags = {}, onChange, fields = defaultFieldRegistry, slots = {}, disabled = false }: JsonLayoutProps) {
  return (
    <>
      {nodes.map((node, i) => (
        <RenderNode key={i} node={node} values={values} flags={flags} onChange={onChange} fields={fields} slots={slots} disabled={disabled} />
      ))}
    </>
  )
}

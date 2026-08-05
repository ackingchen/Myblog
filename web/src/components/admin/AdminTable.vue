<script setup>
const props = defineProps({
  columns: { type: Array, required: true },
  rows: { type: Array, default: () => [] },
  rowKey: { type: String, default: 'id' },
  caption: { type: String, default: '管理列表' },
  emptyText: { type: String, default: '暂无数据' },
})

function valueFor(row, column) {
  if (typeof column.value === 'function') return column.value(row)
  return row?.[column.key]
}

function keyFor(row, index) {
  return row?.[props.rowKey] ?? index
}
</script>

<template>
  <div class="admin-table-shell">
    <table class="admin-data-table">
      <caption>{{ caption }}</caption>
      <thead>
        <tr>
          <th v-for="column in columns" :key="column.key" scope="col">{{ column.label }}</th>
        </tr>
      </thead>
      <tbody>
        <tr
          v-for="(row, rowIndex) in rows"
          :key="keyFor(row, rowIndex)"
          :data-row-key="keyFor(row, rowIndex)"
          :data-post-id="row?.id"
        >
          <td
            v-for="column in columns"
            :key="column.key"
            :data-label="column.label"
            :class="column.class"
          >
            <slot
              :name="`cell-${column.key}`"
              :row="row"
              :value="valueFor(row, column)"
              :column="column"
            >{{ valueFor(row, column) }}</slot>
          </td>
        </tr>
        <tr v-if="!rows.length" class="admin-data-table__empty">
          <td :colspan="columns.length">{{ emptyText }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
.admin-table-shell { min-width: 0; }
.admin-data-table {
  width: 100%;
  border-spacing: 0;
  border-collapse: separate;
  color: var(--ink-2);
}
.admin-data-table caption {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
.admin-data-table th,
.admin-data-table td {
  padding: .85rem .9rem;
  border-bottom: 1px solid var(--line);
  text-align: left;
  vertical-align: middle;
}
.admin-data-table th {
  color: var(--ink-3);
  font-size: .8rem;
  font-weight: 800;
  letter-spacing: .08em;
  text-transform: uppercase;
}
.admin-data-table tbody tr { transition: background .2s; }
.admin-data-table tbody tr:hover { background: var(--line-soft); }
.admin-data-table__empty td { padding: 2rem 1rem; color: var(--ink-3); text-align: center; }

@media (max-width: 47.999rem) {
  .admin-data-table,
  .admin-data-table tbody,
  .admin-data-table tr,
  .admin-data-table td { display: block; width: 100%; }
  .admin-data-table thead {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
  }
  .admin-data-table tbody { display: grid; gap: .8rem; }
  .admin-data-table tbody tr {
    padding: .55rem .8rem;
    border: 1px solid var(--glass-border);
    border-radius: var(--radius-sm);
    background: var(--glass-bg-2);
    box-shadow: var(--glass-sheen);
  }
  .admin-data-table td {
    display: grid;
    grid-template-columns: minmax(5.5rem, .65fr) minmax(0, 1.35fr);
    gap: .75rem;
    min-width: 0;
    padding: .6rem 0;
    border-bottom: 1px solid var(--line-soft);
    overflow-wrap: anywhere;
  }
  .admin-data-table td:last-child { border-bottom: 0; }
  .admin-data-table td::before {
    content: attr(data-label);
    color: var(--ink-3);
    font-size: .8rem;
    font-weight: 800;
    letter-spacing: .04em;
  }
  .admin-data-table__empty td { display: block; border-bottom: 0; }
  .admin-data-table__empty td::before { content: none; }
}
</style>

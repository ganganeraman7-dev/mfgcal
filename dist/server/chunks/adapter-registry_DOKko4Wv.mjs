globalThis.process ??= {};
globalThis.process.env ??= {};
//#region src/lib/timeplan-import/adapters/adapter-registry.ts
/**
* Registry that manages format → adapter mappings.
*
* Adapters register themselves during application startup.
* The registry resolves a format to its corresponding adapter instance.
*/
var AdapterRegistry = class {
	adapters = /* @__PURE__ */ new Map();
	/**
	* Register an adapter for a source format.
	* Throws if an adapter is already registered for the format.
	*/
	register(adapter) {
		if (this.adapters.has(adapter.sourceFormat)) throw new Error(`Adapter already registered for format: ${adapter.sourceFormat} (${this.adapters.get(adapter.sourceFormat).formatName})`);
		this.adapters.set(adapter.sourceFormat, adapter);
	}
	/**
	* Get the adapter for a given format.
	* Returns null if no adapter is registered.
	*/
	getAdapter(format) {
		return this.adapters.get(format) || null;
	}
	/**
	* Check if an adapter is registered for the given format.
	*/
	hasAdapter(format) {
		return this.adapters.has(format);
	}
	/**
	* Get all registered format names (for error messages, diagnostics).
	*/
	getRegisteredFormats() {
		return Array.from(this.adapters.keys());
	}
	/**
	* Get all registered adapters.
	*/
	getAllAdapters() {
		return Array.from(this.adapters.values());
	}
	/**
	* Clear all registrations (for testing only).
	*/
	clear() {
		this.adapters.clear();
	}
};
/**
* Global adapter registry instance.
* Format adapters register themselves here during module initialization.
*
* Usage:
*   // In adapter module (TPI-3+):
*   import { adapterRegistry } from './adapters/adapter-registry';
*   adapterRegistry.register(new ExcelAdapter());
*
*   // In import orchestration:
*   const adapter = adapterRegistry.getAdapter('excel');
*   if (!adapter) throw new Error('No adapter for excel');
*   const result = await adapter.parse({ fileBuffer, fileName, importId });
*/
var adapterRegistry = new AdapterRegistry();
/**
* Resolve an adapter for the given format, returning a ServiceResult.
*
* Provides a cleaner API for service consumers that use ServiceResult pattern.
*/
function resolveAdapter(format) {
	const adapter = adapterRegistry.getAdapter(format);
	if (!adapter) return {
		success: false,
		error: `No adapter registered for format: ${format}. Registered formats: [${adapterRegistry.getRegisteredFormats().join(", ")}]`
	};
	return {
		success: true,
		data: adapter
	};
}
//#endregion
export { resolveAdapter as n, adapterRegistry as t };

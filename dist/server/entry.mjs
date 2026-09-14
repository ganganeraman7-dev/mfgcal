globalThis.process ??= {};
globalThis.process.env ??= {};
import { t as __commonJSMin } from "./chunks/rolldown-runtime_Upwk45wU.mjs";
import { C as renderEndpoint, D as escape, E as isRoute500, F as fetchStateSymbol, I as originPathnameSymbol, L as pipelineSymbol, M as REROUTABLE_STATUS_CODES, N as appSymbol, O as ASTRO_ERROR_HEADER, P as clientAddressSymbol, R as responseSentSymbol$1, T as isRoute404, f as decodeKey, j as REDIRECT_STATUS_CODES, k as ASTRO_GENERATOR, m as generateCspDigest, n as renderPage, z as s } from "./chunks/server_fpG5QRiL.mjs";
import { a as fileExtension, d as removeLeadingForwardSlash, i as collapseDuplicateTrailingSlashes, l as joinPaths, m as slash, n as collapseDuplicateLeadingSlashes, o as hasFileExtension, p as removeTrailingForwardSlash, r as collapseDuplicateSlashes, s as isInternalPath, t as appendForwardSlash, u as prependForwardSlash } from "./chunks/path_llFDGw2q.mjs";
import { C as MultiLevelEncodingError, D as BodySizeLimitError, O as readBodyWithLimit, S as setOriginPathname, T as NOOP_MIDDLEWARE_FN, _ as RedirectSinglePageBuiltModule, a as createConsoleLogger, b as findRouteToRewrite, c as getParams, d as getFallbackRoute, f as routeHasHtmlExtension, g as getRouteGenerator, h as SERVER_ISLAND_COMPONENT, i as PipelineFeatures, k as shouldAppendForwardSlash, l as getProps, m as routeIsRedirect, n as ALL_PIPELINE_FEATURES, o as AstroIntegrationLogger, p as routeIsFallback, r as Pipeline, s as routeComparator, t as Slots, u as getCustom404Route, v as sequence, w as validateAndDecodePathname, x as getOriginPathname, y as copyRequest } from "./chunks/render_gQtLnPpY.mjs";
import { $ as i18nNoLocaleFoundInPath, B as PrerenderClientAddressNotAvailable, D as LocalsReassigned, E as LocalsNotAnObject, J as StaticClientAddressNotAvailable, K as SessionStorageInitError, O as MiddlewareNoDataOrNextCalled, W as ResponseSentError, a as AstroResponseHeadersReassigned, h as ForbiddenRewrite, i as ActionsReturnedInvalidDataError, k as MiddlewareNotAResponse, n as AstroError, o as CacheNotEnabled, q as SessionStorageSaveError, r as ActionNotFoundError, s as ClientAddressNotAvailable } from "./chunks/shorthash_CHw-S7Ke.mjs";
import { n as matchPattern } from "./chunks/remote_Cm3aSJjJ.mjs";
import { EventEmitter } from "node:events";
import { Writable } from "node:stream";
import "cloudflare:workers";
//#region node_modules/unenv/dist/runtime/node/internal/process/hrtime.mjs
var hrtime$1 = /* @__PURE__ */ Object.assign(function hrtime(startTime) {
	const now = Date.now();
	const seconds = Math.trunc(now / 1e3);
	const nanos = now % 1e3 * 1e6;
	if (startTime) {
		let diffSeconds = seconds - startTime[0];
		let diffNanos = nanos - startTime[0];
		if (diffNanos < 0) {
			diffSeconds = diffSeconds - 1;
			diffNanos = 1e9 + diffNanos;
		}
		return [diffSeconds, diffNanos];
	}
	return [seconds, nanos];
}, { bigint: function bigint() {
	return BigInt(Date.now() * 1e6);
} });
//#endregion
//#region node_modules/unenv/dist/runtime/node/internal/tty/read-stream.mjs
var ReadStream = class {
	fd;
	isRaw = false;
	isTTY = false;
	constructor(fd) {
		this.fd = fd;
	}
	setRawMode(mode) {
		this.isRaw = mode;
		return this;
	}
};
//#endregion
//#region node_modules/unenv/dist/runtime/node/internal/tty/write-stream.mjs
var WriteStream = class {
	fd;
	columns = 80;
	rows = 24;
	isTTY = false;
	constructor(fd) {
		this.fd = fd;
	}
	clearLine(dir, callback) {
		callback && callback();
		return false;
	}
	clearScreenDown(callback) {
		callback && callback();
		return false;
	}
	cursorTo(x, y, callback) {
		callback && typeof callback === "function" && callback();
		return false;
	}
	moveCursor(dx, dy, callback) {
		callback && callback();
		return false;
	}
	getColorDepth(env) {
		return 1;
	}
	hasColors(count, env) {
		return false;
	}
	getWindowSize() {
		return [this.columns, this.rows];
	}
	write(str, encoding, cb) {
		if (str instanceof Uint8Array) str = new TextDecoder().decode(str);
		try {
			console.log(str);
		} catch {}
		cb && typeof cb === "function" && cb();
		return false;
	}
};
//#endregion
//#region node_modules/unenv/dist/runtime/_internal/utils.mjs
/* @__NO_SIDE_EFFECTS__ */
function createNotImplementedError(name) {
	return /* @__PURE__ */ new Error(`[unenv] ${name} is not implemented yet!`);
}
/* @__NO_SIDE_EFFECTS__ */
function notImplemented(name) {
	const fn = () => {
		throw /* @__PURE__ */ createNotImplementedError(name);
	};
	return Object.assign(fn, { __unenv__: true });
}
/* @__NO_SIDE_EFFECTS__ */
function notImplementedClass(name) {
	return class {
		__unenv__ = true;
		constructor() {
			throw new Error(`[unenv] ${name} is not implemented yet!`);
		}
	};
}
//#endregion
//#region node_modules/unenv/dist/runtime/node/internal/process/node-version.mjs
var NODE_VERSION = "22.14.0";
//#endregion
//#region node_modules/unenv/dist/runtime/node/internal/process/process.mjs
var Process = class Process extends EventEmitter {
	env;
	hrtime;
	nextTick;
	constructor(impl) {
		super();
		this.env = impl.env;
		this.hrtime = impl.hrtime;
		this.nextTick = impl.nextTick;
		for (const prop of [...Object.getOwnPropertyNames(Process.prototype), ...Object.getOwnPropertyNames(EventEmitter.prototype)]) {
			const value = this[prop];
			if (typeof value === "function") this[prop] = value.bind(this);
		}
	}
	emitWarning(warning, type, code) {
		console.warn(`${code ? `[${code}] ` : ""}${type ? `${type}: ` : ""}${warning}`);
	}
	emit(...args) {
		return super.emit(...args);
	}
	listeners(eventName) {
		return super.listeners(eventName);
	}
	#stdin;
	#stdout;
	#stderr;
	get stdin() {
		return this.#stdin ??= new ReadStream(0);
	}
	get stdout() {
		return this.#stdout ??= new WriteStream(1);
	}
	get stderr() {
		return this.#stderr ??= new WriteStream(2);
	}
	#cwd = "/";
	chdir(cwd) {
		this.#cwd = cwd;
	}
	cwd() {
		return this.#cwd;
	}
	arch = "";
	platform = "";
	argv = [];
	argv0 = "";
	execArgv = [];
	execPath = "";
	title = "";
	pid = 200;
	ppid = 100;
	get version() {
		return `v${NODE_VERSION}`;
	}
	get versions() {
		return { node: NODE_VERSION };
	}
	get allowedNodeEnvironmentFlags() {
		return /* @__PURE__ */ new Set();
	}
	get sourceMapsEnabled() {
		return false;
	}
	get debugPort() {
		return 0;
	}
	get throwDeprecation() {
		return false;
	}
	get traceDeprecation() {
		return false;
	}
	get features() {
		return {};
	}
	get release() {
		return {};
	}
	get connected() {
		return false;
	}
	get config() {
		return {};
	}
	get moduleLoadList() {
		return [];
	}
	constrainedMemory() {
		return 0;
	}
	availableMemory() {
		return 0;
	}
	uptime() {
		return 0;
	}
	resourceUsage() {
		return {};
	}
	ref() {}
	unref() {}
	umask() {
		throw /* @__PURE__ */ createNotImplementedError("process.umask");
	}
	getBuiltinModule() {}
	getActiveResourcesInfo() {
		throw /* @__PURE__ */ createNotImplementedError("process.getActiveResourcesInfo");
	}
	exit() {
		throw /* @__PURE__ */ createNotImplementedError("process.exit");
	}
	reallyExit() {
		throw /* @__PURE__ */ createNotImplementedError("process.reallyExit");
	}
	kill() {
		throw /* @__PURE__ */ createNotImplementedError("process.kill");
	}
	abort() {
		throw /* @__PURE__ */ createNotImplementedError("process.abort");
	}
	dlopen() {
		throw /* @__PURE__ */ createNotImplementedError("process.dlopen");
	}
	setSourceMapsEnabled() {
		throw /* @__PURE__ */ createNotImplementedError("process.setSourceMapsEnabled");
	}
	loadEnvFile() {
		throw /* @__PURE__ */ createNotImplementedError("process.loadEnvFile");
	}
	disconnect() {
		throw /* @__PURE__ */ createNotImplementedError("process.disconnect");
	}
	cpuUsage() {
		throw /* @__PURE__ */ createNotImplementedError("process.cpuUsage");
	}
	setUncaughtExceptionCaptureCallback() {
		throw /* @__PURE__ */ createNotImplementedError("process.setUncaughtExceptionCaptureCallback");
	}
	hasUncaughtExceptionCaptureCallback() {
		throw /* @__PURE__ */ createNotImplementedError("process.hasUncaughtExceptionCaptureCallback");
	}
	initgroups() {
		throw /* @__PURE__ */ createNotImplementedError("process.initgroups");
	}
	openStdin() {
		throw /* @__PURE__ */ createNotImplementedError("process.openStdin");
	}
	assert() {
		throw /* @__PURE__ */ createNotImplementedError("process.assert");
	}
	binding() {
		throw /* @__PURE__ */ createNotImplementedError("process.binding");
	}
	permission = { has: /* @__PURE__ */ notImplemented("process.permission.has") };
	report = {
		directory: "",
		filename: "",
		signal: "SIGUSR2",
		compact: false,
		reportOnFatalError: false,
		reportOnSignal: false,
		reportOnUncaughtException: false,
		getReport: /* @__PURE__ */ notImplemented("process.report.getReport"),
		writeReport: /* @__PURE__ */ notImplemented("process.report.writeReport")
	};
	finalization = {
		register: /* @__PURE__ */ notImplemented("process.finalization.register"),
		unregister: /* @__PURE__ */ notImplemented("process.finalization.unregister"),
		registerBeforeExit: /* @__PURE__ */ notImplemented("process.finalization.registerBeforeExit")
	};
	memoryUsage = Object.assign(() => ({
		arrayBuffers: 0,
		rss: 0,
		external: 0,
		heapTotal: 0,
		heapUsed: 0
	}), { rss: () => 0 });
	mainModule = void 0;
	domain = void 0;
	send = void 0;
	exitCode = void 0;
	channel = void 0;
	getegid = void 0;
	geteuid = void 0;
	getgid = void 0;
	getgroups = void 0;
	getuid = void 0;
	setegid = void 0;
	seteuid = void 0;
	setgid = void 0;
	setgroups = void 0;
	setuid = void 0;
	_events = void 0;
	_eventsCount = void 0;
	_exiting = void 0;
	_maxListeners = void 0;
	_debugEnd = void 0;
	_debugProcess = void 0;
	_fatalException = void 0;
	_getActiveHandles = void 0;
	_getActiveRequests = void 0;
	_kill = void 0;
	_preload_modules = void 0;
	_rawDebug = void 0;
	_startProfilerIdleNotifier = void 0;
	_stopProfilerIdleNotifier = void 0;
	_tickCallback = void 0;
	_disconnect = void 0;
	_handleQueue = void 0;
	_pendingMessage = void 0;
	_channel = void 0;
	_send = void 0;
	_linkedBinding = void 0;
};
//#endregion
//#region node_modules/@cloudflare/unenv-preset/dist/runtime/node/process.mjs
var globalProcess = globalThis["process"];
var getBuiltinModule = globalProcess.getBuiltinModule;
var workerdProcess = getBuiltinModule("node:process");
var unenvProcess = new Process({
	env: globalProcess.env,
	hrtime: hrtime$1,
	nextTick: workerdProcess.nextTick
});
var { exit, features, platform } = workerdProcess;
var { _channel, _debugEnd, _debugProcess, _disconnect, _events, _eventsCount, _exiting, _fatalException, _getActiveHandles, _getActiveRequests, _handleQueue, _kill, _linkedBinding, _maxListeners, _pendingMessage, _preload_modules, _rawDebug, _send, _startProfilerIdleNotifier, _stopProfilerIdleNotifier, _tickCallback, abort, addListener, allowedNodeEnvironmentFlags, arch, argv, argv0, assert: assert$1, availableMemory, binding, channel, chdir, config, connected, constrainedMemory, cpuUsage, cwd, debugPort, disconnect, dlopen, domain, emit, emitWarning, env: env$1, eventNames, execArgv, execPath, exitCode, finalization, getActiveResourcesInfo, getegid, geteuid, getgid, getgroups, getMaxListeners, getuid, hasUncaughtExceptionCaptureCallback, hrtime, initgroups, kill, listenerCount, listeners, loadEnvFile, mainModule, memoryUsage, moduleLoadList, nextTick, off, on, once, openStdin, permission, pid, ppid, prependListener, prependOnceListener, rawListeners, reallyExit, ref, release, removeAllListeners, removeListener, report, resourceUsage, send, setegid, seteuid, setgid, setgroups, setMaxListeners, setSourceMapsEnabled, setuid, setUncaughtExceptionCaptureCallback, sourceMapsEnabled, stderr, stdin, stdout, throwDeprecation, title, traceDeprecation, umask, unref, uptime, version, versions } = unenvProcess;
//#endregion
//#region \0virtual:cloudflare/nodejs-global-inject/@cloudflare/unenv-preset/node/process
globalThis.process = {
	abort,
	addListener,
	allowedNodeEnvironmentFlags,
	hasUncaughtExceptionCaptureCallback,
	setUncaughtExceptionCaptureCallback,
	loadEnvFile,
	sourceMapsEnabled,
	arch,
	argv,
	argv0,
	chdir,
	config,
	connected,
	constrainedMemory,
	availableMemory,
	cpuUsage,
	cwd,
	debugPort,
	dlopen,
	disconnect,
	emit,
	emitWarning,
	env: env$1,
	eventNames,
	execArgv,
	execPath,
	exit,
	finalization,
	features,
	getBuiltinModule,
	getActiveResourcesInfo,
	getMaxListeners,
	hrtime,
	kill,
	listeners,
	listenerCount,
	memoryUsage,
	nextTick,
	on,
	off,
	once,
	pid,
	platform,
	ppid,
	prependListener,
	prependOnceListener,
	rawListeners,
	release,
	removeAllListeners,
	removeListener,
	report,
	resourceUsage,
	setMaxListeners,
	setSourceMapsEnabled,
	stderr,
	stdin,
	stdout,
	title,
	throwDeprecation,
	traceDeprecation,
	umask,
	uptime,
	version,
	versions,
	domain,
	initgroups,
	moduleLoadList,
	reallyExit,
	openStdin,
	assert: assert$1,
	binding,
	send,
	exitCode,
	channel,
	getegid,
	geteuid,
	getgid,
	getgroups,
	getuid,
	setegid,
	seteuid,
	setgid,
	setgroups,
	setuid,
	permission,
	mainModule,
	_events,
	_eventsCount,
	_exiting,
	_maxListeners,
	_debugEnd,
	_debugProcess,
	_fatalException,
	_getActiveHandles,
	_getActiveRequests,
	_kill,
	_preload_modules,
	_rawDebug,
	_startProfilerIdleNotifier,
	_stopProfilerIdleNotifier,
	_tickCallback,
	_disconnect,
	_handleQueue,
	_pendingMessage,
	_channel,
	_send,
	_linkedBinding
};
//#endregion
//#region node_modules/unenv/dist/runtime/mock/noop.mjs
var noop_default = Object.assign(() => {}, { __unenv__: true });
//#endregion
//#region node_modules/unenv/dist/runtime/node/console.mjs
var _console = globalThis.console;
var _stderr = new Writable();
var _stdout = new Writable();
_console?.log;
_console?.info;
_console?.trace;
_console?.debug;
_console?.table;
_console?.error;
_console?.warn;
_console?.createTask;
_console?.clear;
_console?.count;
_console?.countReset;
_console?.dir;
_console?.dirxml;
_console?.group;
_console?.groupEnd;
_console?.groupCollapsed;
_console?.profile;
_console?.profileEnd;
_console?.time;
_console?.timeEnd;
_console?.timeLog;
_console?.timeStamp;
var Console = _console?.Console ?? /* @__PURE__ */ notImplementedClass("console.Console");
var _times = /* @__PURE__ */ new Map();
var _stdoutErrorHandler = noop_default;
var _stderrErrorHandler = noop_default;
//#endregion
//#region node_modules/@cloudflare/unenv-preset/dist/runtime/node/console.mjs
var workerdConsole = globalThis["console"];
var { assert, clear, context, count, countReset, createTask, debug, dir, dirxml, error, group, groupCollapsed, groupEnd, info, log, profile, profileEnd, table, time, timeEnd, timeLog, timeStamp, trace, warn } = workerdConsole;
Object.assign(workerdConsole, {
	Console,
	_ignoreErrors: true,
	_stderr,
	_stderrErrorHandler,
	_stdout,
	_stdoutErrorHandler,
	_times
});
//#endregion
//#region \0virtual:cloudflare/nodejs-global-inject/@cloudflare/unenv-preset/node/console
globalThis.console = workerdConsole;
//#endregion
//#region \0virtual:astro-cloudflare:config
var sessionKVBindingName = "SESSION";
//#endregion
//#region node_modules/devalue/src/constants.js
var MAX_ARRAY_LEN = 2 ** 32 - 1;
var MAX_ARRAY_INDEX = MAX_ARRAY_LEN - 1;
//#endregion
//#region node_modules/devalue/src/utils.js
var DevalueError = class extends Error {
	/**
	* @param {string} message
	* @param {string[]} keys
	* @param {any} [value] - The value that failed to be serialized
	* @param {any} [root] - The root value being serialized
	*/
	constructor(message, keys, value, root) {
		super(message);
		this.name = "DevalueError";
		this.path = keys.join("");
		this.value = value;
		this.root = root;
	}
};
/** @param {any} thing */
function is_primitive(thing) {
	return thing === null || typeof thing !== "object" && typeof thing !== "function";
}
var object_proto_names = /* @__PURE__ */ Object.getOwnPropertyNames(Object.prototype).sort().join("\0");
/** @param {any} thing */
function is_plain_object(thing) {
	const proto = Object.getPrototypeOf(thing);
	return proto === Object.prototype || proto === null || Object.getPrototypeOf(proto) === null || Object.getOwnPropertyNames(proto).sort().join("\0") === object_proto_names;
}
/** @param {any} thing */
function get_type(thing) {
	return Object.prototype.toString.call(thing).slice(8, -1);
}
/** @param {string} char */
function get_escaped_char(char) {
	switch (char) {
		case "\"": return "\\\"";
		case "<": return "\\u003C";
		case "\\": return "\\\\";
		case "\n": return "\\n";
		case "\r": return "\\r";
		case "	": return "\\t";
		case "\b": return "\\b";
		case "\f": return "\\f";
		case "\u2028": return "\\u2028";
		case "\u2029": return "\\u2029";
		default: return char < " " ? `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}` : "";
	}
}
/** @param {string} str */
function stringify_string(str) {
	let result = "";
	let last_pos = 0;
	const len = str.length;
	for (let i = 0; i < len; i += 1) {
		const char = str[i];
		const replacement = get_escaped_char(char);
		if (replacement) {
			result += str.slice(last_pos, i) + replacement;
			last_pos = i + 1;
		}
	}
	return `"${last_pos === 0 ? str : result + str.slice(last_pos)}"`;
}
/** @param {Record<string | symbol, any>} object */
function enumerable_symbols(object) {
	return Object.getOwnPropertySymbols(object).filter((symbol) => Object.getOwnPropertyDescriptor(object, symbol).enumerable);
}
var is_identifier = /^[a-zA-Z_$][a-zA-Z_$0-9]*$/;
/** @param {string} key */
function stringify_key(key) {
	return is_identifier.test(key) ? "." + key : "[" + JSON.stringify(key) + "]";
}
/** @param {number} n */
function is_valid_array_index(n) {
	if (!Number.isInteger(n)) return false;
	if (n < 0) return false;
	if (n > MAX_ARRAY_INDEX) return false;
	return true;
}
/** @param {number} n */
function is_valid_array_len(n) {
	if (!Number.isInteger(n)) return false;
	if (n < 0) return false;
	if (n > MAX_ARRAY_LEN) return false;
	return true;
}
/** @param {string} s */
function is_valid_array_index_string(s) {
	if (s.length === 0) return false;
	if (s.length > 1 && s.charCodeAt(0) === 48) return false;
	for (let i = 0; i < s.length; i++) {
		const c = s.charCodeAt(i);
		if (c < 48 || c > 57) return false;
	}
	return is_valid_array_index(+s);
}
/**
* Finds the populated indices of an array.
* @param {unknown[]} array
*/
function valid_array_indices(array) {
	const keys = Object.keys(array);
	for (var i = keys.length - 1; i >= 0; i--) if (is_valid_array_index_string(keys[i])) break;
	keys.length = i + 1;
	return keys;
}
//#endregion
//#region node_modules/devalue/src/base64.js
/**	@type {(array_buffer: ArrayBuffer) => string} */
function encode_native(array_buffer) {
	return new Uint8Array(array_buffer).toBase64();
}
/**	@type {(base64: string) => ArrayBuffer} */
function decode_native(base64) {
	return Uint8Array.fromBase64(base64).buffer;
}
/** @type {(array_buffer: ArrayBuffer) => string} */
function encode_buffer(array_buffer) {
	return Buffer.from(array_buffer).toString("base64");
}
/**	@type {(base64: string) => ArrayBuffer} */
function decode_buffer(base64) {
	return Uint8Array.from(Buffer.from(base64, "base64")).buffer;
}
/** @type {(array_buffer: ArrayBuffer) => string} */
function encode_legacy(array_buffer) {
	const array = new Uint8Array(array_buffer);
	let binary = "";
	const chunk_size = 32768;
	for (let i = 0; i < array.length; i += chunk_size) {
		const chunk = array.subarray(i, i + chunk_size);
		binary += String.fromCharCode.apply(null, chunk);
	}
	return btoa(binary);
}
/**	@type {(base64: string) => ArrayBuffer} */
function decode_legacy(base64) {
	const binary_string = atob(base64);
	const len = binary_string.length;
	const array = new Uint8Array(len);
	for (let i = 0; i < len; i++) array[i] = binary_string.charCodeAt(i);
	return array.buffer;
}
var native = typeof Uint8Array.fromBase64 === "function";
var buffer = typeof process === "object" && process.versions?.node !== void 0;
var encode64 = native ? encode_native : buffer ? encode_buffer : encode_legacy;
var decode64 = native ? decode_native : buffer ? decode_buffer : decode_legacy;
//#endregion
//#region node_modules/devalue/src/parse.js
/**
* Revive a value serialized with `devalue.stringify`
* @param {string} serialized
* @param {Record<string, (value: any) => any>} [revivers]
*/
function parse$1(serialized, revivers) {
	return unflatten$1(JSON.parse(serialized), revivers);
}
/**
* Revive a value flattened with `devalue.stringify`
* @param {number | any[]} parsed
* @param {Record<string, (value: any) => any>} [revivers]
*/
function unflatten$1(parsed, revivers) {
	if (typeof parsed === "number") return hydrate(parsed, true);
	if (!Array.isArray(parsed) || parsed.length === 0) throw new Error("Invalid input");
	const values = parsed;
	const hydrated = Array(values.length);
	/**
	* A set of values currently being hydrated with custom revivers,
	* used to detect invalid cyclical dependencies
	* @type {Set<number> | null}
	*/
	let hydrating = null;
	/**
	* @param {number} index
	* @returns {any}
	*/
	function hydrate(index, standalone = false) {
		if (index === -1) return void 0;
		if (index === -3) return NaN;
		if (index === -4) return Infinity;
		if (index === -5) return -Infinity;
		if (index === -6) return -0;
		if (standalone || typeof index !== "number") throw new Error(`Invalid input`);
		if (index in hydrated) return hydrated[index];
		const value = values[index];
		if (!value || typeof value !== "object") hydrated[index] = value;
		else if (Array.isArray(value)) if (typeof value[0] === "string") {
			const type = value[0];
			const reviver = revivers && Object.hasOwn(revivers, type) ? revivers[type] : void 0;
			if (reviver) {
				let i = value[1];
				if (typeof i !== "number") i = values.push(value[1]) - 1;
				hydrating ??= /* @__PURE__ */ new Set();
				if (hydrating.has(i)) throw new Error("Invalid circular reference");
				hydrating.add(i);
				hydrated[index] = reviver(hydrate(i));
				hydrating.delete(i);
				return hydrated[index];
			}
			switch (type) {
				case "Date":
					hydrated[index] = new Date(value[1]);
					break;
				case "Set":
					const set = /* @__PURE__ */ new Set();
					hydrated[index] = set;
					for (let i = 1; i < value.length; i += 1) set.add(hydrate(value[i]));
					break;
				case "Map":
					const map = /* @__PURE__ */ new Map();
					hydrated[index] = map;
					for (let i = 1; i < value.length; i += 2) map.set(hydrate(value[i]), hydrate(value[i + 1]));
					break;
				case "RegExp":
					hydrated[index] = new RegExp(value[1], value[2]);
					break;
				case "Object": {
					const wrapped_index = value[1];
					if (typeof values[wrapped_index] === "object" && values[wrapped_index][0] !== "BigInt") throw new Error("Invalid input");
					hydrated[index] = Object(hydrate(wrapped_index));
					break;
				}
				case "BigInt":
					hydrated[index] = BigInt(value[1]);
					break;
				case "null":
					const obj = Object.create(null);
					hydrated[index] = obj;
					for (let i = 1; i < value.length; i += 2) {
						if (value[i] === "__proto__") throw new Error("Cannot parse an object with a `__proto__` property");
						obj[value[i]] = hydrate(value[i + 1]);
					}
					break;
				case "Int8Array":
				case "Uint8Array":
				case "Uint8ClampedArray":
				case "Int16Array":
				case "Uint16Array":
				case "Float16Array":
				case "Int32Array":
				case "Uint32Array":
				case "Float32Array":
				case "Float64Array":
				case "BigInt64Array":
				case "BigUint64Array":
				case "DataView": {
					if (values[value[1]][0] !== "ArrayBuffer") throw new Error("Invalid data");
					const TypedArrayConstructor = globalThis[type];
					const buffer = hydrate(value[1]);
					hydrated[index] = value[2] !== void 0 ? new TypedArrayConstructor(buffer, value[2], value[3]) : new TypedArrayConstructor(buffer);
					break;
				}
				case "ArrayBuffer": {
					const base64 = value[1];
					if (typeof base64 !== "string") throw new Error("Invalid ArrayBuffer encoding");
					const arraybuffer = decode64(base64);
					hydrated[index] = arraybuffer;
					break;
				}
				case "Temporal.Duration":
				case "Temporal.Instant":
				case "Temporal.PlainDate":
				case "Temporal.PlainTime":
				case "Temporal.PlainDateTime":
				case "Temporal.PlainMonthDay":
				case "Temporal.PlainYearMonth":
				case "Temporal.ZonedDateTime": {
					const temporalName = type.slice(9);
					hydrated[index] = Temporal[temporalName].from(value[1]);
					break;
				}
				case "URL": {
					const url = new URL(value[1]);
					hydrated[index] = url;
					break;
				}
				case "URLSearchParams": {
					const url = new URLSearchParams(value[1]);
					hydrated[index] = url;
					break;
				}
				default: throw new Error(`Unknown type ${type}`);
			}
		} else if (value[0] === -7) {
			const len = value[1];
			if (!is_valid_array_len(len)) throw new Error("Invalid input");
			/** @type {any[]} */
			const array = [];
			hydrated[index] = array;
			array[MAX_ARRAY_INDEX] = void 0;
			delete array[MAX_ARRAY_INDEX];
			for (let i = 2; i < value.length; i += 2) {
				const idx = value[i];
				if (!is_valid_array_index(idx) || idx >= len) throw new Error("Invalid input");
				array[idx] = hydrate(value[i + 1]);
			}
			array.length = len;
		} else {
			const array = new Array(value.length);
			hydrated[index] = array;
			for (let i = 0; i < value.length; i += 1) {
				const n = value[i];
				if (n === -2) continue;
				array[i] = hydrate(n);
			}
		}
		else {
			/** @type {Record<string, any>} */
			const object = {};
			hydrated[index] = object;
			for (const key of Object.keys(value)) {
				if (key === "__proto__") throw new Error("Cannot parse an object with a `__proto__` property");
				const n = value[key];
				object[key] = hydrate(n);
			}
		}
		return hydrated[index];
	}
	return hydrate(0);
}
//#endregion
//#region node_modules/devalue/src/stringify.js
/**
* Turn a value into a JSON string that can be parsed with `devalue.parse`
* @param {any} value
* @param {Record<string, (value: any) => any>} [reducers]
*/
function stringify$2(value, reducers) {
	const stringified = run(false, value, reducers);
	return typeof stringified === "string" ? stringified : `[${stringified.join(",")}]`;
}
/**
* @param {boolean} async
* @param {any} value
* @param {Record<string, (value: any) => any>} [reducers]
*/
function run(async, value, reducers) {
	/** @type {any[]} */
	const stringified = [];
	/** @type {Map<any, number>} */
	const indexes = /* @__PURE__ */ new Map();
	/** @type {Array<{ key: string, fn: (value: any) => any }>} */
	const custom = [];
	if (reducers) for (const key of Object.getOwnPropertyNames(reducers)) custom.push({
		key,
		fn: reducers[key]
	});
	/** @type {string[]} */
	const keys = [];
	let p = 0;
	/**
	* @param {any} thing
	* @param {number} [index]
	*/
	function flatten(thing, index) {
		if (thing === void 0) return -1;
		if (Number.isNaN(thing)) return -3;
		if (thing === Infinity) return -4;
		if (thing === -Infinity) return -5;
		if (thing === 0 && 1 / thing < 0) return -6;
		if (indexes.has(thing)) return indexes.get(thing);
		index ??= p++;
		indexes.set(thing, index);
		for (const { key, fn } of custom) {
			const value = fn(thing);
			if (value) {
				stringified[index] = `["${key}",${flatten(value)}]`;
				return index;
			}
		}
		if (typeof thing === "function") throw new DevalueError(`Cannot stringify a function`, keys, thing, value);
		else if (typeof thing === "symbol") throw new DevalueError(`Cannot stringify a Symbol primitive`, keys, thing, value);
		/** @type {string | Promise<any>} */
		let str = "";
		if (is_primitive(thing)) str = stringify_primitive(thing);
		else if (typeof thing.then === "function") {
			if (!async) throw new DevalueError(`Cannot stringify a Promise or thenable — use stringifyAsync instead`, keys, thing, value);
			str = Promise.resolve(thing).then((value) => {
				const i = flatten(value, index);
				if (i < 0) stringified[index] = i;
			});
		} else {
			const type = get_type(thing);
			switch (type) {
				case "Number":
				case "String":
				case "Boolean":
				case "BigInt":
					str = `["Object",${flatten(thing.valueOf())}]`;
					break;
				case "Date":
					str = `["Date","${!isNaN(thing.getDate()) ? thing.toISOString() : ""}"]`;
					break;
				case "URL":
					str = `["URL",${stringify_string(thing.toString())}]`;
					break;
				case "URLSearchParams":
					str = `["URLSearchParams",${stringify_string(thing.toString())}]`;
					break;
				case "RegExp":
					const { source, flags } = thing;
					str = flags ? `["RegExp",${stringify_string(source)},"${flags}"]` : `["RegExp",${stringify_string(source)}]`;
					break;
				case "Array": {
					let mostly_dense = false;
					str = "[";
					for (let i = 0; i < thing.length; i += 1) {
						if (i > 0) str += ",";
						if (Object.hasOwn(thing, i)) {
							keys.push(`[${i}]`);
							str += flatten(thing[i]);
							keys.pop();
						} else if (mostly_dense) str += -2;
						else {
							const populated_keys = valid_array_indices(thing);
							const population = populated_keys.length;
							const d = String(thing.length).length;
							if ((thing.length - population) * 3 > 4 + d + population * (d + 1)) {
								str = "[-7," + thing.length;
								for (let j = 0; j < populated_keys.length; j++) {
									const key = populated_keys[j];
									keys.push(`[${key}]`);
									str += "," + key + "," + flatten(thing[key]);
									keys.pop();
								}
								break;
							} else {
								mostly_dense = true;
								str += -2;
							}
						}
					}
					str += "]";
					break;
				}
				case "Set":
					str = "[\"Set\"";
					for (const value of thing) str += `,${flatten(value)}`;
					str += "]";
					break;
				case "Map":
					str = "[\"Map\"";
					for (const [key, value] of thing) {
						keys.push(`.get(${is_primitive(key) ? stringify_primitive(key) : "..."})`);
						str += `,${flatten(key)},${flatten(value)}`;
						keys.pop();
					}
					str += "]";
					break;
				case "Int8Array":
				case "Uint8Array":
				case "Uint8ClampedArray":
				case "Int16Array":
				case "Uint16Array":
				case "Float16Array":
				case "Int32Array":
				case "Uint32Array":
				case "Float32Array":
				case "Float64Array":
				case "BigInt64Array":
				case "BigUint64Array":
				case "DataView": {
					/** @type {import("./types.js").TypedArray} */
					const typedArray = thing;
					str = "[\"" + type + "\"," + flatten(typedArray.buffer);
					if (typedArray.byteLength !== typedArray.buffer.byteLength) str += `,${typedArray.byteOffset},${typedArray.length}`;
					str += "]";
					break;
				}
				case "ArrayBuffer":
					str = `["ArrayBuffer","${encode64(thing)}"]`;
					break;
				case "Temporal.Duration":
				case "Temporal.Instant":
				case "Temporal.PlainDate":
				case "Temporal.PlainTime":
				case "Temporal.PlainDateTime":
				case "Temporal.PlainMonthDay":
				case "Temporal.PlainYearMonth":
				case "Temporal.ZonedDateTime":
					str = `["${type}",${stringify_string(thing.toString())}]`;
					break;
				default:
					if (!is_plain_object(thing)) throw new DevalueError(`Cannot stringify arbitrary non-POJOs`, keys, thing, value);
					if (enumerable_symbols(thing).length > 0) throw new DevalueError(`Cannot stringify POJOs with symbolic keys`, keys, thing, value);
					if (Object.getPrototypeOf(thing) === null) {
						str = "[\"null\"";
						for (const key of Object.keys(thing)) {
							if (key === "__proto__") throw new DevalueError(`Cannot stringify objects with __proto__ keys`, keys, thing, value);
							keys.push(stringify_key(key));
							str += `,${stringify_string(key)},${flatten(thing[key])}`;
							keys.pop();
						}
						str += "]";
					} else {
						str = "{";
						let started = false;
						for (const key of Object.keys(thing)) {
							if (key === "__proto__") throw new DevalueError(`Cannot stringify objects with __proto__ keys`, keys, thing, value);
							if (started) str += ",";
							started = true;
							keys.push(stringify_key(key));
							str += `${stringify_string(key)}:${flatten(thing[key])}`;
							keys.pop();
						}
						str += "}";
					}
			}
		}
		stringified[index] = str;
		return index;
	}
	const index = flatten(value);
	if (index < 0) return `${index}`;
	return stringified;
}
/**
* @param {any} thing
* @returns {string}
*/
function stringify_primitive(thing) {
	const type = typeof thing;
	if (type === "string") return stringify_string(thing);
	if (thing === void 0) return (-1).toString();
	if (thing === 0 && 1 / thing < 0) return (-6).toString();
	if (type === "bigint") return `["BigInt","${thing}"]`;
	return String(thing);
}
//#endregion
//#region node_modules/astro/dist/actions/consts.js
var ACTION_QUERY_PARAMS = {
	actionName: "_action",
	actionPayload: "_astroActionPayload"
};
//#endregion
//#region node_modules/astro/dist/actions/runtime/client.js
var codeToStatusMap = {
	BAD_REQUEST: 400,
	UNAUTHORIZED: 401,
	PAYMENT_REQUIRED: 402,
	FORBIDDEN: 403,
	NOT_FOUND: 404,
	METHOD_NOT_ALLOWED: 405,
	NOT_ACCEPTABLE: 406,
	PROXY_AUTHENTICATION_REQUIRED: 407,
	REQUEST_TIMEOUT: 408,
	CONFLICT: 409,
	GONE: 410,
	LENGTH_REQUIRED: 411,
	PRECONDITION_FAILED: 412,
	CONTENT_TOO_LARGE: 413,
	URI_TOO_LONG: 414,
	UNSUPPORTED_MEDIA_TYPE: 415,
	RANGE_NOT_SATISFIABLE: 416,
	EXPECTATION_FAILED: 417,
	MISDIRECTED_REQUEST: 421,
	UNPROCESSABLE_CONTENT: 422,
	LOCKED: 423,
	FAILED_DEPENDENCY: 424,
	TOO_EARLY: 425,
	UPGRADE_REQUIRED: 426,
	PRECONDITION_REQUIRED: 428,
	TOO_MANY_REQUESTS: 429,
	REQUEST_HEADER_FIELDS_TOO_LARGE: 431,
	UNAVAILABLE_FOR_LEGAL_REASONS: 451,
	INTERNAL_SERVER_ERROR: 500,
	NOT_IMPLEMENTED: 501,
	BAD_GATEWAY: 502,
	SERVICE_UNAVAILABLE: 503,
	GATEWAY_TIMEOUT: 504,
	HTTP_VERSION_NOT_SUPPORTED: 505,
	VARIANT_ALSO_NEGOTIATES: 506,
	INSUFFICIENT_STORAGE: 507,
	LOOP_DETECTED: 508,
	NETWORK_AUTHENTICATION_REQUIRED: 511
};
var statusToCodeMap = Object.fromEntries(Object.entries(codeToStatusMap).map(([key, value]) => [value, key]));
var ActionError = class ActionError extends Error {
	type = "AstroActionError";
	code = "INTERNAL_SERVER_ERROR";
	status = 500;
	constructor(params) {
		super(params.message);
		this.code = params.code;
		this.status = ActionError.codeToStatus(params.code);
		if (params.stack) this.stack = params.stack;
	}
	static codeToStatus(code) {
		return codeToStatusMap[code];
	}
	static statusToCode(status) {
		return statusToCodeMap[status] ?? "INTERNAL_SERVER_ERROR";
	}
	static fromJson(body) {
		if (isInputError(body)) return new ActionInputError(body.issues);
		if (isActionError(body)) return new ActionError(body);
		return new ActionError({ code: "INTERNAL_SERVER_ERROR" });
	}
};
function isActionError(error) {
	return typeof error === "object" && error != null && "type" in error && error.type === "AstroActionError";
}
function isInputError(error) {
	return typeof error === "object" && error != null && "type" in error && error.type === "AstroActionInputError" && "issues" in error && Array.isArray(error.issues);
}
var ActionInputError = class extends ActionError {
	type = "AstroActionInputError";
	issues;
	fields;
	constructor(issues) {
		super({
			message: `Failed to validate: ${JSON.stringify(issues, null, 2)}`,
			code: "BAD_REQUEST"
		});
		this.issues = issues;
		this.fields = {};
		for (const issue of issues) if (issue.path.length > 0) {
			const key = issue.path[0].toString();
			this.fields[key] ??= [];
			this.fields[key]?.push(issue.message);
		}
	}
};
function deserializeActionResult(res) {
	if (res.type === "error") {
		let json;
		try {
			json = JSON.parse(res.body);
		} catch {
			return {
				data: void 0,
				error: new ActionError({
					message: res.body,
					code: "INTERNAL_SERVER_ERROR"
				})
			};
		}
		if (Object.assign({
			"ASSETS_PREFIX": void 0,
			"BASE_URL": "/",
			"DEV": false,
			"MODE": "production",
			"PROD": true,
			"SITE": "https://mfgcal.com",
			"SSR": true
		}, {
			OS: "Windows_NT",
			Path: "C:\\Sheet Metal Calculator\\node_modules\\.bin;C:\\node_modules\\.bin;C:\\Users\\raman\\AppData\\Local\\nvm\\v26.3.0\\node_modules\\npm\\node_modules\\@npmcli\\run-script\\lib\\node-gyp-bin;C:\\Program Files\\Python314\\Scripts\\;C:\\Program Files\\Python314\\;C:\\Windows\\system32;C:\\Windows;C:\\Windows\\System32\\Wbem;C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\;C:\\Windows\\System32\\OpenSSH\\;C:\\Program Files (x86)\\NVIDIA Corporation\\PhysX\\Common;C:\\Program Files\\Git\\cmd;C:\\Users\\raman\\AppData\\Local\\nvm;C:\\nvm4w\\nodejs;C:\\Users\\raman\\AppData\\Local\\Microsoft\\WindowsApps;C:\\Users\\raman\\AppData\\Local\\Muse Hub\\lib;C:\\Users\\raman\\AppData\\Local\\Programs\\Microsoft VS Code\\bin;C:\\Users\\raman\\AppData\\Local\\Programs\\Kiro\\bin;C:\\Users\\raman\\.local\\bin;C:\\Users\\raman\\AppData\\Local\\Microsoft\\WinGet\\Links;C:\\Users\\raman\\AppData\\Local\\Kiro-Cli\\"
		})?.PROD) return {
			error: ActionError.fromJson(json),
			data: void 0
		};
		else {
			const error = ActionError.fromJson(json);
			error.stack = actionResultErrorStack.get();
			return {
				error,
				data: void 0
			};
		}
	}
	if (res.type === "empty") return {
		data: void 0,
		error: void 0
	};
	return {
		data: parse$1(res.body, { URL: (href) => new URL(href) }),
		error: void 0
	};
}
var actionResultErrorStack = /* @__PURE__ */ (function actionResultErrorStackFn() {
	let errorStack;
	return {
		set(stack) {
			errorStack = stack;
		},
		get() {
			return errorStack;
		}
	};
})();
function getActionQueryString(name) {
	return `?${new URLSearchParams({ [ACTION_QUERY_PARAMS.actionName]: name }).toString()}`;
}
(function(A) {
	return A[A.Static = 1] = "Static", A[A.Dynamic = 2] = "Dynamic", A[A.ImportMeta = 3] = "ImportMeta", A[A.StaticSourcePhase = 4] = "StaticSourcePhase", A[A.DynamicSourcePhase = 5] = "DynamicSourcePhase", A[A.StaticDeferPhase = 6] = "StaticDeferPhase", A[A.DynamicDeferPhase = 7] = "DynamicDeferPhase", A;
})({});
new Uint8Array(new Uint16Array([1]).buffer)[0];
var C = () => {
	return A = "AGFzbQEAAAABKwhgAAF/YAF/AX9gAABgAn9/AX9gBH9/f38AYAN/f38Bf2ABfwBgA39/fwADPj0CAgEEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgABBQICAgYBAQYBAQEFAQEBAQECAgIBAQEDAQEHAQMDBAUBcAECAgUHAQGCAoCAAgYPAn8BQaCLBAt/AEGgiwQLB80BHgZtZW1vcnkCAAJzYQACAWUABQJpcwAGAmllAAcCc3MACAJzZQAJAml0AAoCYWkACwJpZAAMAmlwAA0CZXMADgJlZQAPA2VscwAQA2VsZQARA2VzcwASAnJpABMCcmUAFAFmABUCbXMAFgJyYQAXA2FrcwAYA2FrZQAZA2F2cwAaA2F2ZQAbA3JzYQAcBXBhcnNlAB0LX19oZWFwX2Jhc2UDAQtfaW5pdGlhbGl6ZQABGV9faW5kaXJlY3RfZnVuY3Rpb25fdGFibGUBAAkHAQBBAQsBAAwBAQrcVD0oAEHYCkGAwAA2AgBB0ApBoIsENgIAQbgKQSo2AgBB1ApBgIAENgIACwQAEAALWQBB6AkgADYCACAAQQF0IgBBADsBoIsEQewJIABBoosEajYCAEHECUEANgIAQdQJQQA2AgBBzAlBADYCAEHICUEANgIAQdwJQQA2AgBB0AlBADYCAEGgiwQLuAEBAn9B7AlB7AkoAgAiBEEoajYCAAJAQdQJKAIAIgVFBEBBxAkgBDYCAAwBCyAFIAQ2AiQLQdQJIAQ2AgBB2AkgBTYCACAEIAA2AgggBEIANwIgIAQgA0EBRiIAOgAYIAQgAzYCFCAEQQA2AhAgBCACNgIEIAQgATYCACAEQQNBAUECIAAbIANBAkYiARs2AhwgBCACIAJBAmpBACAAGyABGzYCDCADQQFrQQFNBEBB8AlBAToAAAsLdwECf0HsCUHsCSgCACIEQRhqNgIAAkBB3AkoAgAiBUUEQEHICSAENgIADAELIAUgBDYCFAtB3AkgBDYCACAEIAM2AgwgBCACNgIIIAQgATYCBCAEIAA2AgBB4AkoAgAhACAEQQA2AhQgBCAANgIQQfAJQQE6AAALCABB9AkoAgALEwBBzAkoAgAoAgBBoIsEa0EBdQscAQF/QcwJKAIAKAIEIgBBoIsEa0EBdUF/IAAbCxMAQcwJKAIAKAIIQaCLBGtBAXULHAEBf0HMCSgCACgCDCIAQaCLBGtBAXVBfyAAGwsLAEHMCSgCACgCHAscAQF/QcwJKAIAKAIQIgBBoIsEa0EBdUF/IAAbCzUBAn9BfyEAAkACQAJAQcwJKAIAKAIUIgFBAWsOAgIBAAsgAUGgiwRrQQF1DwtBfiEACyAACwsAQcwJKAIALQAYCxMAQdAJKAIAKAIAQaCLBGtBAXULEwBB0AkoAgAoAgRBoIsEa0EBdQscAQF/QdAJKAIAKAIIIgBBoIsEa0EBdUF/IAAbCxwBAX9B0AkoAgAoAgwiAEGgiwRrQQF1QX8gABsLEwBB0AkoAgAoAhBBoIsEa0EBdQslAQF/QcwJQcwJKAIAIgBBJGpBxAkgABsoAgAiADYCACAAQQBHCyUBAX9B0AlB0AkoAgAiAEEUakHICSAAGygCACIANgIAIABBAEcLCABB+AktAAALCABB8AktAAALKwEBf0H8CUH8CSgCACIAQRBqQcwJKAIAQSBqIAAbKAIAIgA2AgAgAEEARwsTAEH8CSgCACgCAEGgiwRrQQF1CxMAQfwJKAIAKAIEQaCLBGtBAXULEwBB/AkoAgAoAghBoIsEa0EBdQsTAEH8CSgCACgCDEGgiwRrQQF1CwoAQfwJQQA2AgALow4BBn8jAEGA0ABrIgQkAEH4CUEBOgAAQYAIIQBBhApBgAg2AgBBnApBnosEIgFB6AkoAgBBAXRqIgU2AgBB8AlBADoAAEGACkEAOwEAQYIKQQA7AQBBiApBADoAAEH0CUEANgIAQeQJQQA6AABBjAogBEGAEGo2AgBBkAogBDYCAEGUCkEAOgAAA0AgACECQZgKIAFBAmoiADYCAAJAAkACfwJAAkAgASAFSQRAIAAvAQAiA0EJa0EFSQ0EAkACQAJAAkACQCADQeUAaw4FAQYGBgIACyADQSBGDQggA0EvRg0DIANBO0YNAgwFC0GCCi8BAA0BIAAQHkUNASABQQRqQYIIQQoQHw0BECBBmAooAgAhAEH4CS0AAA0BQYQKIAA2AgAgACICIQEMBQsgAS8BBEHtAEcNACAAEB5FDQAgASkABkLwgLyDoI6AOlINABAhQZgKKAIAIQALQYQKIAA2AgAMBgsgAS8BBCIAQSpHBEAgAEEvRw0CECIMBQtBARAjDAQLIAAhAUEAQeQJLQAADQIaDAELQfgJQQA6AAALA0ACQEGYCiABQQJqIgA2AgACQAJAAkAgASAFSQRAAkACQAJAAkACQAJAAkACQAJAAkACQAJAIAAvAQAiA0Egaw4QDw4IDg4ODggBBQ4OBA4OCQALAkACQAJAAkAgA0HbAGsODwURBhERDRERAxEBERERAgALIANBCWtBBUkNESADQfsAaw4DCBAJEAtBggovAQANDyAAEB5FDQ8gAUEEakGCCEEKEB8NDxAgDA8LIAEvAQRB7QBHDQ4gABAeRQ0OIAEpAAZC8IC8g6COgDpSDQ4QIQwOCyABLwEEQewARw0NIAAQHkUNDSABQQZqQbIIQQYQHw0NIAEvAQwQJEUNDUGUCkEBOgAADA0LQYIKQYIKLwEAIgBBAWo7AQAgBEGAEGogAEEDdGoiAEEBNgIAIAAgAjYCBAwMC0GCCkGCCi8BACIAQQFqOwEAIARBgBBqIABBA3RqIgBBCDYCACAAIAI2AgQMCwtBggovAQAiAEUNDEGCCiAAQQFrOwEADAoLQYAKLwEAIgBFDQlBggovAQAiA0UNCSADQQN0IARqQfgPaigCAEEFRw0JIAQgAEECdGpBBGsoAgAiACgCBA0JIAAgAkECajYCBEGYCiABQQRqNgIAQQEQJRogAEGYCigCACIANgIQQZgKIABBAms2AgAMCQtBggovAQAiAEUNCkGCCiAAQQFrIgM7AQBBgAovAQAiAEUNCCAEQYAQaiADQf//A3FBA3RqKAIAQQVHDQggBCAAQQJ0akEEaygCACIDKAIERQRAIAMgAkECajYCBAsgAyABQQRqNgIMQYAKIABBAWs7AQAMCAsCQCACLwEAQSlHDQBB1AkoAgAiAEUNACAAKAIMIAJBAmpHDQBB1AlB2AkoAgAiADYCACAABEAgAEEANgIkDAELQcQJQQA2AgALQYIKQYIKLwEAIgBBAWo7AQAgBEGAEGogAEEDdGoiAEEGQQJBlAotAAAbNgIAIAAgAjYCBEGUCkEAOgAADAcLQYIKLwEAIgBFDQhBggogAEEBayIAOwEAIARBgBBqIABB//8DcUEDdGooAgBBBEYNAwwGCyADECYMBQsCQCABLwEEIgBBKkcEQCAAQS9HDQEQIgwHC0EBECMMBgsCQCACLwEAIgEQJwRAAkACQAJAIAFBK2sOBAEIAgAICyACQQJrLwEAQTBrQf//A3FBCkkNAwwHCyACQQJrLwEAQStGDQIMBgsgAkECay8BAEEtRg0BDAULIAFBKUcNACAEQYAQakGCCi8BAEEDdGooAgQQKA0ECwJAAkBBggovAQAiAEUgAUHmAEdyDQAgBEGAEGogAEEDdGoiA0EIaygCAEEBRw0AIAJBAmsvAQBB7wBHDQEgAkEEaxApRQ0BIANBBGsoAgBBnglBAxAqRQ0BDAULIAFB/QBHDQAgBEGAEGogAEEDdGoiACgCBBArDQQgACgCAEEGRg0ECyACECwNA0GICi0AACABQS9GcSABQQBHc0UNAwJAQdwJKAIAIgBFDQAgAiAAKAIASQ0AIAIgACgCBE0NBAsDQCACQaCLBEsEQEGECiACQQJrIgI2AgAgAi8BACIBEC1FDQELCyABQf//A3EQLgRAA0AgAkGgiwRLBEBBhAogAkECayICNgIAIAIvAQAQLg0BCwsgAhAvDQQLQYgKQQE6AAAMBAtBggpBggovAQAiAEEBajsBACAEQYAQaiAAQQN0aiIAIAI2AgQgAEEDNgIACxAwDAILQYAKLwEARUGCCi8BAEVB5AktAABBf3NxcQwFCxAxQYgKQQA6AAALQYQKQZgKKAIAIgI2AgALQZgKKAIAIQEMAQsLEDJBAAshAyAEQYDQAGokACADDwsgAiEAC0GYCigCACEBDAALAAsWACAAQaCLBEYEQEEBDwsgAEECaxAzC0MBA38CQCACRQ0AA0AgAC0AACIEIAEtAAAiBUYEQCABQQFqIQEgAEEBaiEAIAJBAWsiAg0BDAILCyAEIAVrIQMLIAML0ggBBX9BmApBmAooAgAiBEEMaiIBNgIAQdwJKAIAIQNBARAlIQICQAJAAkACQAJAAkAgAUGYCigCACIARgRAIAIQNEUNAQtB4AkgBDYCAAJAAkACQCACQSpHBEAgAkH7AEcNAUGYCiAAQQJqNgIAQQEQJSECQZwKKAIAIQFBmAooAgAhAANAAkAgAkH//wNxIgJBIkYgAkEnRnJFBEAgAhA1GkGYCigCACECDAELIAIQJkGYCkGYCigCAEECaiICNgIAC0EBECUaIAAgAhA2IgJBLEYEQEGYCkGYCigCAEECajYCAEEBECUhAgsgAkH9AEYNAyAAQZgKKAIAIgBGDQggACABTQ0ACwwHC0GYCiAAQQJqNgIAQQEQJRpBmAooAgAiACAAEDYaDAILQfgJQQA6AAACQAJAAkACQAJAAkAgAkHhAGsODAIIBAEIAwgICAgIBQALIAJB9gBGDQQMBwtBmAogAEEOaiIENgIAAkACQAJAAkBBARAlQeEAaw4GAAwCDAwBDAtBmAooAgAiASkAAkLzgOSD4I3AMVINCyABLwEKEC5FDQtBmAogAUEKajYCAEEAECUaC0GYCigCACIDQQJqQaIIQQ4QHw0KAkAgAy8BECIBECQNACABQShrDgMACwALC0GYCiADQRBqNgIAQQEQJSIBQSpGBEBBmApBmAooAgBBAmo2AgBBARAlIQELIAFBKEcNAQwKC0GYCigCACIDKQACQuyAhIOwjsA5Ug0JIAMvAQoiARAkRSABQfsAR3ENCUGYCiADQQpqNgIAQQEQJSIBQfsARg0JC0GYCigCACEDIAEQNRpBmAooAgAiASADTQ0IIAAgBCADIAEQBAwKC0GYCiAAQQpqNgIAQQAQJRpBmAooAgAhAAtBmAogAEEQajYCAEEBECUiAEEqRgRAQZgKQZgKKAIAQQJqNgIAQQEQJSEACwwJCwJAIAApAAJC7ICEg7COwDlSDQAgAC8BChAtRQ0AQZgKIABBCmo2AgBBARAlIQAMCQsgAEEEaiEAC0GYCiAAQQZqNgIAQZwKKAIAIQMDQEEBECUhAEGYCigCACIBIANLDQcgABA3IQJBmAooAgAiACABRg0EIAJBPUYEQEEBEDghAkGYCigCACEACyACQSxHDQRBmAogAEECajYCAAwACwALQfAJQQE6AABBmApBmAooAgBBAmo2AgALQQEQJSEAQZgKKAIAIQECQCAAQeYARw0AIAFBAmpBnAhBBhAfDQBBmAogAUEIajYCACAEQQEQJUEAEDkgA0EUakHICSADGyECA0AgAigCACIARQ0CIABCADcCCCAAQRRqIQIMAAsAC0GYCiABQQJrNgIACw8LIAAhAQwCCyAAIARBAEEAEARBmAogAEEMajYCAA8LEDIPC0GYCiABQQJrNgIADwtBmAooAgAhASAAEDUaIAFBmAooAgAiACABIAAQBEGYCiAAQQJrNgIAC4oLAQp/QZgKQZgKKAIAIgZBDGoiCTYCAEEBECUhAEGYCigCACECAkACQAJAAkACQAJAAn8gAEEuRgRAQZgKIAJBAmo2AgBBARAlIgBB5ABHBEAgAEHzAEcEQCAAQe0ARw0HQZgKKAIAIgBBAmpBjAhBBhAfDQdBhAooAgAiARA6RQRAIAEvAQBBLkYNCAsgBiAGIABBCGpBAhADDwtBmAooAgAiAEECakGSCEEKEB8NBkGECigCACIBEDpFBEAgAS8BAEEuRg0HC0GYCiAAQQxqNgIAQQEhCEEFIQRBARAlIQBBAQwCC0GYCigCACIAKQACQuWAmIPQjIA5Ug0FQYQKKAIAIgEQOkUEQCABLwEAQS5GDQYLQZgKIABBCmo2AgBBByEEQQEhBUEBECUhAEEBIQhBAgwBCwJAAkAgAEHzAEcgAiAJTXJFBEBB8wAhACACQQJqQZIIQQoQHw0BIAIvAQwQJEUNAUGYCiACQQxqIgA2AgBBASEIQQEQJSEBIABBmAooAgAiBEcEQEHmACEAIAFB5gBHBEBBBSEEIAEhAEEBDAULQQEhAyAEQQJqQZwIQQYQHw0FIAQvAQgQLUUNBQtBmAogAjYCAEEHIQRBASEHQQAhCCABIQBBAAwDC0EHIQRBASEHIABB5ABHIAIgBkEKak1yDQFB5AAhACACKQACQuWAmIPQjIA5Ug0AIAIvAQoQJEUNAEGYCiACQQpqNgIAQSohAEEBIQVBAiEDQQEQJSIBQSpGDQRBmAogAjYCAEEAIQUgASEAQQAMAgsgAiEEDAILQQALIQMgAEEoRgRAQYwKKAIAQYIKLwEAIgVBA3RqIgBBBTYCAEGCCiAFQQFqOwEAIABBmAooAgAiAjYCBEGECigCAC8BAEEuRg0EQZgKIAJBAmo2AgBBARAlIQAgBkGYCigCACIBQQAgAhADQdQJKAIAIQMgCARAIAMgBDYCHAtBgApBgAovAQAiBEEBajsBAEGQCigCACAEQQJ0aiADNgIAAkAgAEEiRiAAQSdGckUEQAJAIABB4ABHDQBBnAooAgAhBiABIQADQCAAIgIgBk8NAQJAAkAgAEECaiIALwEAIgdB3ABrDgUAAgICBQELIAJBBGohAAwBCyAHQSRHDQAgAi8BBEH7AEcNAAsLQZgKIAFBAms2AgAPCyAAECZBmAooAgAhAAtBmAogAEECaiIANgIAAkACQAJAQQEQJUEpaw4EAQICAAILQZgKQZgKKAIAQQJqNgIAQQEQJRogAyAANgIEQZgKKAIAIQAgA0EBOgAYIAMgADYCEAwIC0GCCiAFOwEAIAMgADYCBEGYCigCACEAIANBAToAGCADIABBAmo2AgxBgAogBDsBAA8LQZgKQZgKKAIAQQJrNgIADwsgB0UgAEH7AEdyRQRAQZgKKAIAIQBBggovAQANBkGcCigCACEBA0ACQAJAIAAgAUkEQEEBECUiAEEiRiAAQSdGcg0BIABB/QBHDQJBmApBmAooAgBBAmo2AgALQQEQJSEBQZgKKAIAIQAgAUHmAEYEQCAAQQJqQZwIQQYQHw0HC0GYCiAAQQhqNgIAQQEQJSIAQSJHIABBJ0dxDQYgBiAAQQAQOQ8LIAAQJgtBmApBmAooAgBBAmoiADYCAAwACwALAkACQCAAQSdrDgQDAQEDAAsgAEEiRg0CC0GYCigCACEECyAEIAlHDQBBmAogBEECazYCAA8LIABBKkcgBXENAkGCCi8BAA0CQZgKKAIAIQBBnAooAgAhAgNAIAAgAk8NASAALwEAIgFBJ0cgAUEiR3EEQEGYCiAAQQJqIgA2AgAMAQUgBiABIAMQOQ8LAAsACxAyCw8LQZgKQZgKKAIAQQJrNgIADwtBmAogAEECazYCAAtDAQN/QZgKKAIAIQBBnAooAgAhAgNAAkAgAEECaiEBIAAgAk8NACABIQAgAS8BAEEKaw4EAAEBAAELC0GYCiABNgIAC3ABBH9BmAooAgBBAmohAUGcCigCACEEAkADQCABIgJBAmohASACIARPDQEgAS8BACEDAkAgAEUEQCADQSpGDQEgA0EKaw4EAwICAwILIANBKkcNAQsgAi8BBEEvRw0ACyACQQRqIQELQZgKIAE2AgALCwAgAEGfgIAEEDwLfQEEf0GcCigCACEDQZgKKAIAIQEDQAJAAkACQCABLwEAIgJBL0YEQCABLwECIgFBKkcEQCABQS9GDQJBLw8LIAAQIwwCCyAABEAgAhAkDQIMAwsgAhAuDQEMAgsQIgtBmApBmAooAgAiBEECaiIBNgIAIAMgBEsNAQsLIAILhgEBBH9BmAooAgAhAUGcCigCACEEAkADQAJAIAEiAkECaiEBIAIgBE8NACABLwEAIgMgAEYNAiADQdwARwRAIANBCmsOBAECAgECCyACQQRqIQEgAi8BBEENRw0BIAJBBmogASACLwEGQQpGGyEBDAELC0GYCiABNgIAEDIPC0GYCiABNgIAC24BAX8CQCAAQSlHIABBKGtB//8DcUEHSXEgAEEhayIBQQVNQQBBASABdEExcRtyRQRAIABBOmsiAUH//wNxQSVPQr+AgICgAiABrYinQQFxRXINAQtBAQ8LIABB/QBHIABB+wBrQf//A3FBBElxCy4BAX9BASEBAkAgAEGUCUEFECoNACAAQZ4JQQMQKg0AIABBpAlBAhAqIQELIAELbwEBfwJ/IAAvAQAiARAkIAFBKUZyIAFB/QBGckUEQEEAIAFB3QBHDQEaCwNAAkAgAEGgiwRNDQAgARAkRQ0AIABBAmsiAC8BACEBDAELC0EBIAFBKUYgAUHdAEZyIAFB/QBGcg0AGiABEDRBAXMLCz4BAn8CQCAAIAJBAXQiAmsiBEECaiIAQaCLBEkNACAAIAEgAhAfDQAgAEGgiwRGBEBBAQ8LIAQQMyEDCyADC4MBAQJ/QQEhAgJAAkACQAJAAkACQCAALwEAIgFBO2sOBAUEBAEACwJAIAFB5QBrDgQDBAQCAAsgAUEpRg0EIAFB+QBHDQMgAEECa0GwCUEGECoPCyAAQQJrLwEAQT1GDwsgAEECa0GoCUEEECoPCyAAQQJrQbwJQQMQKg8LQQAhAgsgAguqAwECfwJAAkACQAJAAkACQAJAAkACQAJAIAAvAQBB5ABrDhQAAQIJCQkJAwkJBAUJCQYJBwkJCAkLAkACQCAAQQJrLwEAQekAaw4EAAoKAQoLIABBBGtBuAhBAhAqDwsgAEEEa0G8CEEDECoPCwJAAkACQCAAQQJrLwEAQfMAaw4DAAECCgsgAEEEay8BACIBQeEARwRAIAFB7ABHDQogAEEGa0HlABA7DwsgAEEGa0HjABA7DwsgAEEEa0HCCEEEECoPCyAAQQRrQcoIQQYQKg8LIABBAmsvAQBB7wBHDQYgAEEEay8BAEHlAEcNBiAAQQZrLwEAIgFB8ABHBEAgAUHjAEcNByAAQQhrQdYIQQYQKg8LIABBCGtB4ghBAhAqDwsgAEECa0HmCEEEECoPC0EBIQIgAEECayIAQekAEDsNBCAAQe4IQQUQKg8LIABBAmtB5AAQOw8LIABBAmtB+AhBBxAqDwsgAEECa0GGCUEEECoPCyAAQQJrLwEAIgFB7wBHBEAgAUHlAEcNASAAQQRrQe4AEDsPCyAAQQRrQY4JQQMQKiECCyACCzQBAX8gAEGgAUYgAEEJayIBQRdNQQBBASABdEGfgIAEcRtyRQRAIAAQNCAAQS5HcQ8LQQELCwAgAEGNgIAEEDwLSAECfwJAIAAvAQAiAkHlAEcEQCACQesARw0BIABBAmtB5ghBBBAqDwsgAEECay8BAEH1AEcNACAAQQRrQcoIQQYQKiEBCyABC94BAQR/QZgKKAIAIQBBnAooAgAhAwJAAkADQAJAIAAiAUECaiEAIAEgA08NAAJAAkACQCAALwEAIgJB3ABrDgUCBAQEAQALIAJBJEcNAyABLwEEQfsARw0DQZgKIAFBBGoiAjYCAEGMCigCAEGCCi8BACIAQQN0aiIBQQQ2AgBBggogAEEBajsBACABIAI2AgQPC0GYCiAANgIAQYIKQYIKLwEAQQFrIgE7AQBBjAooAgAgAUH//wNxQQN0aigCAEEDRw0DDAQLIAFBBGohAAwBCwtBmAogADYCAAsQMgsL2wEBBH9BmAooAgAhAEGcCigCACEDA0AgAEECaiEBAkACQCAAIANPDQACQAJAAkAgAS8BACICQdsAaw4CAQIACyABIQAgAkEKaw4EAgQEAgMLAkADQAJAIAFBAmohACABIANPDQACQAJAIAAvAQAiAkHcAGsOAgAEAQsgAUEEaiEBDAILIAAhASACQQprDgQAAQEAAQsLQZgKIAA2AgAQMkGYCigCACEADAQLQZgKIAA2AgAMAwsgAEEEaiEADAILQZgKIAE2AgAQMg8LIAJBL0cNAAtBmAogADYCAAszAQF/QeQJQQE6AABBmAooAgAhAEGYCkGcCigCAEECajYCAEH0CSAAQaCLBGtBAXU2AgALPQEBfwJ/QQEgAC8BACIBQQlrQf//A3FBBUkgAUGAAXJBoAFGcg0AGkEAIAEQNEUNABogABA6IAFBLkdyCwteAQF/AkAgAEH4/wNxQShGIABBIWsiAUEFTUEAQQEgAXRBMXEbckUEQCAAQTprIgFB//8DcUElT0K/gICAoAMgAa2Ip0EBcUVyDQELQQEPCyAAQfsAa0H//wNxQQRJC1cBA39BmAooAgAhAQNAAkAgAEH//wNxIgIQJARAIAAhAwwBCyAAIQMgAhA0DQBBACEDQZgKIAFBAmoiAjYCACABLwECIQAgAiEBIAANAQsLIANB//8DcQulAQEEfwJAQZgKKAIAIgMvAQAiBUHhAEcEQCABIQIgACEEDAELQZgKIANBBGo2AgBBARAlIQJBmAooAgAhBAJAIAJBIkYgAkEnRnJFBEAgAhA1GkGYCigCACECDAELIAIQJkGYCkGYCigCAEECaiICNgIAC0EBECUhBUGYCigCACEDCyADIARHBEAgBCACQQAgACAAIAFGIgAbQQAgASAAGxAECyAFC9MEAQd/QZgKKAIAIQECQCAAQd//A3FB2wBGBEAgAS8BACEFQZgKIAFBAmo2AgBB/QBB3QAgBUH7AEYbIQZBARAlIQNBnAooAgAhBwNAAkAgBiADQf//A3EiAkZBmAooAgAiASAHS3INAAJAIAJBLkcNACABLwECQS5HDQAgAS8BBEEuRw0AQZgKIAFBBmo2AgBBARAlEDchAwwCCwJAAn8CQCAFQfsARgRAAkAgAkEiRiACQSdGckUEQCACQdsARw0BQQAQOBpBmApBmAooAgBBAmo2AgAgAQwECyACECZBmApBmAooAgBBAmo2AgAgAQwDCyABIQAgA0Ewa0H//wNxQQlLDQEDQCAAIgJBAmohACACLwECIgNBMGtB//8DcUEKSQ0AIANBwQBrIgRBHk1BAEEBIAR0Qb+AgYQEcRsNACADQeEAayIEQRdNQQBBASAEdEG/wIEEcRsNAAJAAkAgA0Eraw4EAAEAAgELIAIvAQBBIHJB5QBGDQELC0GYCiAANgIAIAEMAgsgAkEsRgRAQZgKIAFBAmo2AgBBARAlIQMMBQsgAhA3IQIMAgsgAhA1GkGYCigCAAshAEEBECUiAkE6RgRAQZgKQZgKKAIAQQJqNgIAQQEQJRA3IQIMAQsgACABTQ0AIAEgACABIAAQBAsgAkE9RgRAQQAQOCECC0GYCigCACEBIAJBLEcNAEGYCiABQQJqNgIAQQEQJSEDDAELC0GYCiABQQJqNgIADAELIAAQNRpBmAooAgAiACABTQ0AIAEgACABIAAQBAtBARAlC54NAQx/QYQKQZgKKAIAIgE2AgBBkAooAgAhCkGMCigCACEHQZwKKAIAIQxBggovAQAhCyABIgQhAgJAA0BBmAogAkECaiIJNgIAIAIgDE8EQEEAIQYMAgsCQAJAIAkvAQAiAxAuDQACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkACQAJAAkBBggovAQAiBSALRw0AIAMhBgJAAkAgA0Epaw4EGgEBGgALIANBO0YgA0HdAEZyIANB/QBGcg0XCyAAIAhxQQFHDQACQCADQSJrDg4MExMTEwwFCRMTCBMTDQALAkAgA0HbAGsODwYTBxMTDhMTBBMCExMTAwALAkAgA0H7AGsOAwoTCwALIANBCmsOBBgSEhgSCwJAIANBImsODgsSEhISCwQIEhIHEhIMAAsCQCADQdsAaw4PBRIGEhINEhIDEgESEhICAAsCQCADQQprDgQVEhIVAAsgA0H7AGsOAwgRCRELIAUNECAJEB5FDRAgAkEEakGCCEEKEB8NEBAgDBALIAIvAQRB7QBHDQ8gCRAeRQ0PIAIpAAZC8IC8g6COgDpSDQ8QIQwPCyACLwEEQewARw0OIAkQHkUNDiACQQZqQbIIQQYQHw0OIAIvAQwQJEUNDkGUCkEBOgAADA4LIAcgBUEDdGoiAUEBNgIAQYIKIAVBAWo7AQAgASAENgIEDA0LIAcgBUEDdGoiAUEINgIAQYIKIAVBAWo7AQAgASAENgIEDAwLIAVFDQxBggogBUEBazsBAAwLCyAFRQ0KQYAKLwEAIgFFDQogByAFQQN0akEIaygCAEEFRw0KIAogAUECdGpBBGsoAgAiASgCBA0KIAEgBEECajYCBEGYCiACQQRqNgIAQQEQJRogAUGYCigCACIBNgIQQZgKIAFBAms2AgAMCgsgBUUNCkGCCiAFQQFrIgY7AQBBgAovAQAiAUUNCSAHIAZB//8DcUEDdGooAgBBBUcNCSAKIAFBAnRqQQRrKAIAIgYoAgRFBEAgBiAEQQJqNgIECyAGIAJBBGo2AgxBgAogAUEBazsBAAwJCwJAIAQvAQBBKUcNAEHUCSgCACIBRQ0AIAEoAgwgBEECakcNAEHUCUHYCSgCACIBNgIAIAEEQCABQQA2AiQMAQtBxAlBADYCAAsgByAFQQN0aiIBQQZBAkGUCi0AABs2AgBBggogBUEBajsBACABIAQ2AgRBlApBADoAAAwICyAFRQ0IQYIKIAVBAWsiATsBACAHIAFB//8DcUEDdGooAgBBBEYNAwwHCyADECYMBgsCQCACLwEEIgJBKkcEQCACQS9HDQEQIgwJC0EBECMMCAsCQCAELwEAIgEQJwRAAkACQAJAIAFBK2sOBAEJAgAJCyAEQQJrLwEAQTBrQf//A3FBCkkNAwwICyAEQQJrLwEAQStGDQIMBwsgBEECay8BAEEtRg0BDAYLIAFBKUcNACAHIAVBA3RqKAIEECgNBQsCQAJAIAVFIAFB5gBHcg0AIAcgBUEDdGoiAkEIaygCAEEBRw0AIARBAmsvAQBB7wBHDQEgBEEEaxApRQ0BIAJBBGsoAgBBnglBAxAqRQ0BDAYLIAFB/QBHDQAgByAFQQN0aiICKAIEECsNBSACKAIAQQZGDQULIAQQLA0EQYgKLQAAIAFBL0ZxIAFBAEdzRQ0EQdwJKAIAIgZFDQIgBCAGKAIASQ0CIAQiAiAGKAIETQ0EDAMLIAcgBUEDdGoiASAENgIEQYIKIAVBAWo7AQAgAUEDNgIACxAwDAMLIAQhAgsDQCACQaCLBEsEQCACQQJrIgIvAQAiARAtRQ0BCwsgARAuBEADQCACQaCLBEsEQEGECiACQQJrIgI2AgAgAi8BABAuDQELCyACEC8NAQtBiApBAToAAAwBCxAxQYgKQQA6AAALQYQKQZgKKAIAIgE2AgAMAQsQMgtBACEGQeQJLQAADQMCQCABIARGBEAgAEUNAUGCCi8BACALRiAIcUUNAUEBIQggASEEQZgKKAIALwEAIgZBCmsOBAUCAgUCCyADQS9GBEBBiAotAABBAXMhCAwBC0EBIQggA0Ewa0H//wNxQQpJIANB3/8DcUHBAGtB//8DcUEaSXIgA0EkRiADQd8ARnJyIANB/wBLcg0AIAEhBAJAAkAgA0Enaw4DAwEDAAsCQCADQd0Aaw4EAwEBAwALIANBIkYgA0H9AEZyDQELQQAhCAsgASEEC0GYCigCACECDAELCyADDwsgBguvBAEHfyABQSJGIAFBJ0ZyRQRAEDIPC0GYCigCACEDIAEQJiAAIANBAmpBmAooAgBBARADIAIEQEHUCSgCAEEEQQYgAkEBRhs2AhwLQZgKQZgKKAIAQQJqNgIAQQAQJSEAQZgKKAIAIQQCQAJAIABB9wBHDQAgBC8BAkHpAEcNACAELwEEQfQARw0AIAQvAQZB6ABGDQELQZgKIARBAms2AgAPC0GYCiAEQQhqNgIAAkBBARAlQfsARwRADAELQewJKAIAIQNB1AkoAgAhBUGYCigCACIGIQBBACECA0AgAyEBQZgKIABBAmo2AgBBARAlIQBBmAooAgAhBwJAAkACQCAAQSJHBEAgAEEnRw0BQScQJgwCC0EiECYMAQsgABA1IQNBmAooAgAhAAwBC0GYCigCAEECaiEAQZgKIAA2AgBBARAlIQMLIANBOkcEQAwCC0GYCkGYCigCAEECajYCAEEBECUiA0EiRiADQSdGckUEQAwCC0GYCigCACEIIAMQJkHsCSABQRRqIgM2AgBBmAooAgAhCSABQQA2AhAgASAINgIIIAEgADYCBCABIAc2AgAgASAJQQJqIgA2AgwCQCACRQRAIAUgATYCIAwBCyACIAE2AhALQZgKIAA2AgACQEEBECUiAEEsRwRAIABB/QBGDQEMAwtBmApBmAooAgBBAmoiADYCACABIQIMAQsLIAUgBjYCECAFQZgKKAIAQQJqNgIMDwtBmAogBDYCAAstAQF/AkAgAC8BAEEuRw0AIABBAmsvAQBBLkcNACAAQQRrLwEAQS5GIQELIAELNQEBfwJAIABBoIsESQ0AIAAvAQAgAUcNACAAQaCLBEYEQEEBDwsgAEECay8BABAtIQILIAILKQEBfyAAQaABRiAAQQlrIgJBF01BAEEBIAJ0IAFxG3JFBEBBAA8LQQELC8cBAQBBgggLvwF4AHAAbwByAHQAZQB0AGEAbwB1AHIAYwBlAHIAbwBtAHUAbgBjAHQAaQBvAG4AbABhAHMAcwB2AG8AeQBpAGUAZABlAGwAZQBjAG8AbgB0AGkAbgBpAG4AcwB0AGEAbgB0AHkAYgByAGUAYQByAGUAdAB1AHIAZABlAGIAdQBnAGcAZQBhAHcAYQBpAHQAaAByAHcAaABpAGwAZQBmAG8AcgBpAGYAYwBhAHQAYwBmAGkAbgBhAGwAbABlAGwAcw==", "undefined" != typeof Buffer ? Buffer.from(A, "base64") : Uint8Array.from(atob(A), (A) => A.charCodeAt(0));
	var A;
};
WebAssembly.compile(C()).then(WebAssembly.instantiate).then(({ exports: A }) => {});
//#endregion
//#region node_modules/astro/dist/actions/runtime/server.js
function getActionContext(context) {
	const callerInfo = getCallerInfo(context);
	const actionResultAlreadySet = Boolean(context.locals._actionPayload);
	let action = void 0;
	if (callerInfo && context.request.method === "POST" && !actionResultAlreadySet) action = {
		calledFrom: callerInfo.from,
		name: callerInfo.name,
		handler: async () => {
			const pipeline = Reflect.get(context, pipelineSymbol);
			const callerInfoName = shouldAppendForwardSlash(pipeline.manifest.trailingSlash, pipeline.manifest.buildFormat) ? removeTrailingForwardSlash(callerInfo.name) : callerInfo.name;
			let baseAction;
			try {
				baseAction = await pipeline.getAction(callerInfoName);
			} catch (error) {
				if (error instanceof Error && "name" in error && typeof error.name === "string" && error.name === ActionNotFoundError.name) return {
					data: void 0,
					error: new ActionError({ code: "NOT_FOUND" })
				};
				throw error;
			}
			const bodySizeLimit = pipeline.manifest.actionBodySizeLimit;
			let input;
			try {
				input = await parseRequestBody(context.request, bodySizeLimit);
			} catch (e) {
				if (e instanceof ActionError) return {
					data: void 0,
					error: e
				};
				if (e instanceof TypeError) return {
					data: void 0,
					error: new ActionError({ code: "UNSUPPORTED_MEDIA_TYPE" })
				};
				throw e;
			}
			const omitKeys = [
				"props",
				"getActionResult",
				"callAction",
				"redirect"
			];
			const actionAPIContext = Object.create(Object.getPrototypeOf(context), Object.fromEntries(Object.entries(Object.getOwnPropertyDescriptors(context)).filter(([key]) => !omitKeys.includes(key))));
			Reflect.set(actionAPIContext, ACTION_API_CONTEXT_SYMBOL, true);
			return baseAction.bind(actionAPIContext)(input);
		}
	};
	function setActionResult(actionName, actionResult) {
		context.locals._actionPayload = {
			actionResult,
			actionName
		};
	}
	return {
		action,
		setActionResult,
		serializeActionResult,
		deserializeActionResult
	};
}
function getCallerInfo(ctx) {
	if (ctx.routePattern === "/_actions/[...path]") return {
		from: "rpc",
		name: ctx.url.pathname.replace(/^.*\/_actions\//, "")
	};
	const queryParam = ctx.url.searchParams.get(ACTION_QUERY_PARAMS.actionName);
	if (queryParam) return {
		from: "form",
		name: queryParam
	};
}
async function parseRequestBody(request, bodySizeLimit) {
	const contentType = request.headers.get("content-type");
	const contentLengthHeader = request.headers.get("content-length");
	const contentLength = contentLengthHeader ? Number.parseInt(contentLengthHeader, 10) : void 0;
	const hasContentLength = typeof contentLength === "number" && Number.isFinite(contentLength);
	if (!contentType) return void 0;
	if (hasContentLength && contentLength > bodySizeLimit) throw new ActionError({
		code: "CONTENT_TOO_LARGE",
		message: `Request body exceeds ${bodySizeLimit} bytes`
	});
	try {
		if (hasContentType(contentType, formContentTypes)) {
			if (!hasContentLength) {
				const body = await readBodyWithLimit(request.clone(), bodySizeLimit);
				return await new Request(request.url, {
					method: request.method,
					headers: request.headers,
					body: toArrayBuffer(body)
				}).formData();
			}
			return await request.clone().formData();
		}
		if (hasContentType(contentType, ["application/json"])) {
			if (contentLength === 0) return void 0;
			if (!hasContentLength) {
				const body = await readBodyWithLimit(request.clone(), bodySizeLimit);
				if (body.byteLength === 0) return void 0;
				return JSON.parse(new TextDecoder().decode(body));
			}
			return await request.clone().json();
		}
	} catch (e) {
		if (e instanceof BodySizeLimitError) throw new ActionError({
			code: "CONTENT_TOO_LARGE",
			message: `Request body exceeds ${bodySizeLimit} bytes`
		});
		throw e;
	}
	throw new TypeError("Unsupported content type");
}
var ACTION_API_CONTEXT_SYMBOL = /* @__PURE__ */ Symbol.for("astro.actionAPIContext");
var formContentTypes = ["application/x-www-form-urlencoded", "multipart/form-data"];
function hasContentType(contentType, expected) {
	const type = contentType.split(";")[0].toLowerCase();
	return expected.some((t) => type === t);
}
function serializeActionResult(res) {
	if (res.error) {
		if (Object.assign({
			"ASSETS_PREFIX": void 0,
			"BASE_URL": "/",
			"DEV": false,
			"MODE": "production",
			"PROD": true,
			"SITE": "https://mfgcal.com",
			"SSR": true
		}, { OS: "Windows_NT" })?.DEV) actionResultErrorStack.set(res.error.stack);
		let body2;
		if (res.error instanceof ActionInputError) body2 = {
			type: res.error.type,
			issues: res.error.issues,
			fields: res.error.fields
		};
		else body2 = {
			...res.error,
			message: res.error.message
		};
		return {
			type: "error",
			status: res.error.status,
			contentType: "application/json",
			body: JSON.stringify(body2)
		};
	}
	if (res.data === void 0) return {
		type: "empty",
		status: 204
	};
	let body;
	try {
		body = stringify$2(res.data, { URL: (value) => value instanceof URL && value.href });
	} catch (e) {
		let hint = ActionsReturnedInvalidDataError.hint;
		if (res.data instanceof Response) hint = REDIRECT_STATUS_CODES.includes(res.data.status) ? "If you need to redirect when the action succeeds, trigger a redirect where the action is called. See the Actions guide for server and client redirect examples: https://docs.astro.build/en/guides/actions." : "If you need to return a Response object, try using a server endpoint instead. See https://docs.astro.build/en/guides/endpoints/#server-endpoints-api-routes";
		throw new AstroError({
			...ActionsReturnedInvalidDataError,
			message: ActionsReturnedInvalidDataError.message(String(e)),
			hint
		});
	}
	return {
		type: "data",
		status: 200,
		contentType: "application/json+devalue",
		body
	};
}
function toArrayBuffer(buffer) {
	const copy = new Uint8Array(buffer.byteLength);
	copy.set(buffer);
	return copy.buffer;
}
//#endregion
//#region node_modules/astro/dist/actions/utils.js
function hasActionPayload(locals) {
	return "_actionPayload" in locals;
}
function createGetActionResult(locals) {
	return (actionFn) => {
		if (!hasActionPayload(locals) || actionFn.toString() !== getActionQueryString(locals._actionPayload.actionName)) return;
		return deserializeActionResult(locals._actionPayload.actionResult);
	};
}
function createCallAction(context) {
	return (baseAction, input) => {
		Reflect.set(context, ACTION_API_CONTEXT_SYMBOL, true);
		return baseAction.bind(context)(input);
	};
}
//#endregion
//#region node_modules/astro/dist/core/cookies/cookies.js
var import_dist = (/* @__PURE__ */ __commonJSMin(((exports) => {
	Object.defineProperty(exports, "__esModule", { value: true });
	exports.parse = parseCookie;
	exports.stringifySetCookie = stringifySetCookie;
	exports.serialize = stringifySetCookie;
	exports.stringifySetCookie = stringifySetCookie;
	exports.serialize = stringifySetCookie;
	/**
	* RegExp to match cookie-name in RFC 6265 sec 4.1.1
	* This refers out to the obsoleted definition of token in RFC 2616 sec 2.2
	* which has been replaced by the token definition in RFC 7230 appendix B.
	*
	* cookie-name       = token
	* token             = 1*tchar
	* tchar             = "!" / "#" / "$" / "%" / "&" / "'" /
	*                     "*" / "+" / "-" / "." / "^" / "_" /
	*                     "`" / "|" / "~" / DIGIT / ALPHA
	*
	* Note: Allowing more characters - https://github.com/jshttp/cookie/issues/191
	* Allow same range as cookie value, except `=`, which delimits end of name.
	*/
	var cookieNameRegExp = /^[\u0021-\u003A\u003C\u003E-\u007E]+$/;
	/**
	* RegExp to match cookie-value in RFC 6265 sec 4.1.1
	*
	* cookie-value      = *cookie-octet / ( DQUOTE *cookie-octet DQUOTE )
	* cookie-octet      = %x21 / %x23-2B / %x2D-3A / %x3C-5B / %x5D-7E
	*                     ; US-ASCII characters excluding CTLs,
	*                     ; whitespace DQUOTE, comma, semicolon,
	*                     ; and backslash
	*
	* Allowing more characters: https://github.com/jshttp/cookie/issues/191
	* Comma, backslash, and DQUOTE are not part of the parsing algorithm.
	*/
	var cookieValueRegExp = /^[\u0021-\u003A\u003C-\u007E]*$/;
	/**
	* RegExp to match domain-value in RFC 6265 sec 4.1.1
	*
	* domain-value      = <subdomain>
	*                     ; defined in [RFC1034], Section 3.5, as
	*                     ; enhanced by [RFC1123], Section 2.1
	* <subdomain>       = <label> | <subdomain> "." <label>
	* <label>           = <let-dig> [ [ <ldh-str> ] <let-dig> ]
	*                     Labels must be 63 characters or less.
	*                     'let-dig' not 'letter' in the first char, per RFC1123
	* <ldh-str>         = <let-dig-hyp> | <let-dig-hyp> <ldh-str>
	* <let-dig-hyp>     = <let-dig> | "-"
	* <let-dig>         = <letter> | <digit>
	* <letter>          = any one of the 52 alphabetic characters A through Z in
	*                     upper case and a through z in lower case
	* <digit>           = any one of the ten digits 0 through 9
	*
	* Keep support for leading dot: https://github.com/jshttp/cookie/issues/173
	*
	* > (Note that a leading %x2E ("."), if present, is ignored even though that
	* character is not permitted, but a trailing %x2E ("."), if present, will
	* cause the user agent to ignore the attribute.)
	*/
	var domainValueRegExp = /^([.]?[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)([.][a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$/i;
	/**
	* RegExp to match path-value in RFC 6265 sec 4.1.1
	*
	* path-value        = <any CHAR except CTLs or ";">
	* CHAR              = %x01-7F
	*                     ; defined in RFC 5234 appendix B.1
	*/
	var pathValueRegExp = /^[\u0020-\u003A\u003D-\u007E]*$/;
	var __toString = Object.prototype.toString;
	var NullObject = /* @__PURE__ */ (() => {
		const C = function() {};
		C.prototype = Object.create(null);
		return C;
	})();
	/**
	* Parse a `Cookie` header.
	*
	* Parse the given cookie header string into an object
	* The object has the various cookies as keys(names) => values
	*/
	function parseCookie(str, options) {
		const obj = new NullObject();
		const len = str.length;
		if (len < 2) return obj;
		const dec = options?.decode || decode;
		let index = 0;
		do {
			const eqIdx = eqIndex(str, index, len);
			if (eqIdx === -1) break;
			const endIdx = endIndex(str, index, len);
			if (eqIdx > endIdx) {
				index = str.lastIndexOf(";", eqIdx - 1) + 1;
				continue;
			}
			const key = valueSlice(str, index, eqIdx);
			if (obj[key] === void 0) obj[key] = dec(valueSlice(str, eqIdx + 1, endIdx));
			index = endIdx + 1;
		} while (index < len);
		return obj;
	}
	function stringifySetCookie(_name, _val, _opts) {
		const cookie = typeof _name === "object" ? _name : {
			..._opts,
			name: _name,
			value: String(_val)
		};
		const enc = (typeof _val === "object" ? _val : _opts)?.encode || encodeURIComponent;
		if (!cookieNameRegExp.test(cookie.name)) throw new TypeError(`argument name is invalid: ${cookie.name}`);
		const value = cookie.value ? enc(cookie.value) : "";
		if (!cookieValueRegExp.test(value)) throw new TypeError(`argument val is invalid: ${cookie.value}`);
		let str = cookie.name + "=" + value;
		if (cookie.maxAge !== void 0) {
			if (!Number.isInteger(cookie.maxAge)) throw new TypeError(`option maxAge is invalid: ${cookie.maxAge}`);
			str += "; Max-Age=" + cookie.maxAge;
		}
		if (cookie.domain) {
			if (!domainValueRegExp.test(cookie.domain)) throw new TypeError(`option domain is invalid: ${cookie.domain}`);
			str += "; Domain=" + cookie.domain;
		}
		if (cookie.path) {
			if (!pathValueRegExp.test(cookie.path)) throw new TypeError(`option path is invalid: ${cookie.path}`);
			str += "; Path=" + cookie.path;
		}
		if (cookie.expires) {
			if (!isDate(cookie.expires) || !Number.isFinite(cookie.expires.valueOf())) throw new TypeError(`option expires is invalid: ${cookie.expires}`);
			str += "; Expires=" + cookie.expires.toUTCString();
		}
		if (cookie.httpOnly) str += "; HttpOnly";
		if (cookie.secure) str += "; Secure";
		if (cookie.partitioned) str += "; Partitioned";
		if (cookie.priority) switch (typeof cookie.priority === "string" ? cookie.priority.toLowerCase() : void 0) {
			case "low":
				str += "; Priority=Low";
				break;
			case "medium":
				str += "; Priority=Medium";
				break;
			case "high":
				str += "; Priority=High";
				break;
			default: throw new TypeError(`option priority is invalid: ${cookie.priority}`);
		}
		if (cookie.sameSite) switch (typeof cookie.sameSite === "string" ? cookie.sameSite.toLowerCase() : cookie.sameSite) {
			case true:
			case "strict":
				str += "; SameSite=Strict";
				break;
			case "lax":
				str += "; SameSite=Lax";
				break;
			case "none":
				str += "; SameSite=None";
				break;
			default: throw new TypeError(`option sameSite is invalid: ${cookie.sameSite}`);
		}
		return str;
	}
	/**
	* Find the `;` character between `min` and `len` in str.
	*/
	function endIndex(str, min, len) {
		const index = str.indexOf(";", min);
		return index === -1 ? len : index;
	}
	/**
	* Find the `=` character between `min` and `max` in str.
	*/
	function eqIndex(str, min, max) {
		const index = str.indexOf("=", min);
		return index < max ? index : -1;
	}
	/**
	* Slice out a value between startPod to max.
	*/
	function valueSlice(str, min, max) {
		let start = min;
		let end = max;
		do {
			const code = str.charCodeAt(start);
			if (code !== 32 && code !== 9) break;
		} while (++start < end);
		while (end > start) {
			const code = str.charCodeAt(end - 1);
			if (code !== 32 && code !== 9) break;
			end--;
		}
		return str.slice(start, end);
	}
	/**
	* URL-decode string value. Optimized to skip native call when no %.
	*/
	function decode(str) {
		if (str.indexOf("%") === -1) return str;
		try {
			return decodeURIComponent(str);
		} catch (e) {
			return str;
		}
	}
	/**
	* Determine if value is a Date.
	*/
	function isDate(val) {
		return __toString.call(val) === "[object Date]";
	}
})))();
var DELETED_EXPIRATION = /* @__PURE__ */ new Date(0);
var DELETED_VALUE = "deleted";
var responseSentSymbol = /* @__PURE__ */ Symbol.for("astro.responseSent");
var identity = (value) => value;
var AstroCookie = class {
	value;
	constructor(value) {
		this.value = value;
	}
	json() {
		if (this.value === void 0) throw new Error(`Cannot convert undefined to an object.`);
		return JSON.parse(this.value);
	}
	number() {
		return Number(this.value);
	}
	boolean() {
		if (this.value === "false") return false;
		if (this.value === "0") return false;
		return Boolean(this.value);
	}
};
var AstroCookies = class {
	#request;
	#requestValues;
	#outgoing;
	#consumed;
	constructor(request) {
		this.#request = request;
		this.#requestValues = null;
		this.#outgoing = null;
		this.#consumed = false;
	}
	/**
	* Astro.cookies.delete(key) is used to delete a cookie. Using this method will result
	* in a Set-Cookie header added to the response.
	* @param key The cookie to delete
	* @param options Options related to this deletion, such as the path of the cookie.
	*/
	delete(key, options) {
		const { maxAge: _ignoredMaxAge, expires: _ignoredExpires, ...sanitizedOptions } = options || {};
		const serializeOptions = {
			expires: DELETED_EXPIRATION,
			...sanitizedOptions
		};
		this.#ensureOutgoingMap().set(key, [
			DELETED_VALUE,
			(0, import_dist.serialize)(key, DELETED_VALUE, serializeOptions),
			false
		]);
	}
	/**
	* Astro.cookies.get(key) is used to get a cookie value. The cookie value is read from the
	* request. If you have set a cookie via Astro.cookies.set(key, value), the value will be taken
	* from that set call, overriding any values already part of the request.
	* @param key The cookie to get.
	* @returns An object containing the cookie value as well as convenience methods for converting its value.
	*/
	get(key, options = void 0) {
		if (this.#outgoing?.has(key)) {
			let [serializedValue, , isSetValue] = this.#outgoing.get(key);
			if (isSetValue) return new AstroCookie(serializedValue);
			else return;
		}
		const decode = options?.decode ?? decodeURIComponent;
		const values = this.#ensureParsed();
		if (key in values) {
			const value = values[key];
			if (value) {
				let decodedValue;
				try {
					decodedValue = decode(value);
				} catch (_error) {
					decodedValue = value;
				}
				return new AstroCookie(decodedValue);
			}
		}
	}
	/**
	* Astro.cookies.has(key) returns a boolean indicating whether this cookie is either
	* part of the initial request or set via Astro.cookies.set(key)
	* @param key The cookie to check for.
	* @param _options This parameter is no longer used.
	* @returns
	*/
	has(key, _options) {
		if (this.#outgoing?.has(key)) {
			let [, , isSetValue] = this.#outgoing.get(key);
			return isSetValue;
		}
		return this.#ensureParsed()[key] !== void 0;
	}
	/**
	* Astro.cookies.set(key, value) is used to set a cookie's value. If provided
	* an object it will be stringified via JSON.stringify(value). Additionally you
	* can provide options customizing how this cookie will be set, such as setting httpOnly
	* in order to prevent the cookie from being read in client-side JavaScript.
	* @param key The name of the cookie to set.
	* @param value A value, either a string or other primitive or an object.
	* @param options Options for the cookie, such as the path and security settings.
	*/
	set(key, value, options) {
		if (this.#consumed) {
			const warning = /* @__PURE__ */ new Error("Astro.cookies.set() was called after the cookies had already been sent to the browser.\nThis may have happened if this method was called in an imported component.\nPlease make sure that Astro.cookies.set() is only called in the frontmatter of the main page.");
			warning.name = "Warning";
			console.warn(warning);
		}
		let serializedValue;
		if (typeof value === "string") serializedValue = value;
		else {
			let toStringValue = value.toString();
			if (toStringValue === Object.prototype.toString.call(value)) serializedValue = JSON.stringify(value);
			else serializedValue = toStringValue;
		}
		const serializeOptions = {};
		if (options) Object.assign(serializeOptions, options);
		this.#ensureOutgoingMap().set(key, [
			serializedValue,
			(0, import_dist.serialize)(key, serializedValue, serializeOptions),
			true
		]);
		if (this.#request[responseSentSymbol]) throw new AstroError({ ...ResponseSentError });
	}
	/**
	* Merges a new AstroCookies instance into the current instance. Any new cookies
	* will be added to the current instance, overwriting any existing cookies with the same name.
	*/
	merge(cookies) {
		const outgoing = cookies.#outgoing;
		if (outgoing) for (const [key, value] of outgoing) this.#ensureOutgoingMap().set(key, value);
	}
	/**
	* Astro.cookies.header() returns an iterator for the cookies that have previously
	* been set by either Astro.cookies.set() or Astro.cookies.delete().
	* This method is primarily used by adapters to set the header on outgoing responses.
	* @returns
	*/
	*headers() {
		if (this.#outgoing == null) return;
		for (const [, value] of this.#outgoing) yield value[1];
	}
	/**
	* Marks the cookies as consumed and returns the header values.
	* After consumption, any subsequent `set()` calls will warn.
	*/
	consume() {
		this.#consumed = true;
		return this.headers();
	}
	/**
	* @deprecated Use the instance method `cookies.consume()` instead.
	* Kept for backward compatibility with adapters.
	*/
	static consume(cookies) {
		return cookies.consume();
	}
	#ensureParsed() {
		if (!this.#requestValues) this.#parse();
		if (!this.#requestValues) this.#requestValues = /* @__PURE__ */ Object.create(null);
		return this.#requestValues;
	}
	#ensureOutgoingMap() {
		if (!this.#outgoing) this.#outgoing = /* @__PURE__ */ new Map();
		return this.#outgoing;
	}
	#parse() {
		const raw = this.#request.headers.get("cookie");
		if (!raw) return;
		this.#requestValues = (0, import_dist.parse)(raw, { decode: identity });
	}
};
//#endregion
//#region node_modules/astro/dist/core/cookies/response.js
var astroCookiesSymbol = /* @__PURE__ */ Symbol.for("astro.cookies");
function attachCookiesToResponse(response, cookies) {
	Reflect.set(response, astroCookiesSymbol, cookies);
}
function getCookiesFromResponse(response) {
	let cookies = Reflect.get(response, astroCookiesSymbol);
	if (cookies != null) return cookies;
	else return;
}
function* getSetCookiesFromResponse(response) {
	const cookies = getCookiesFromResponse(response);
	if (!cookies) return [];
	for (const headerValue of cookies.consume()) yield headerValue;
	return [];
}
//#endregion
//#region node_modules/astro/dist/core/routing/pattern.js
function getPattern(segments, base, addTrailingSlash) {
	const pathname = segments.map((segment) => {
		if (segment.length === 1 && segment[0].spread) return "(?:\\/(.*?))?";
		else return "\\/" + segment.map((part) => {
			if (part.spread) return "(.*?)";
			else if (part.dynamic) return "([^/]+?)";
			else return part.content.normalize().replace(/\?/g, "%3F").replace(/#/g, "%23").replace(/%5B/g, "[").replace(/%5D/g, "]").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
		}).join("");
	}).join("");
	const trailing = addTrailingSlash && segments.length ? getTrailingSlashPattern(addTrailingSlash) : "$";
	let initial = "\\/";
	if (addTrailingSlash === "never" && base !== "/" && pathname !== "") initial = "";
	return new RegExp(`^${pathname || initial}${trailing}`);
}
function getTrailingSlashPattern(addTrailingSlash) {
	if (addTrailingSlash === "always") return "\\/$";
	if (addTrailingSlash === "never") return "$";
	return "\\/?$";
}
//#endregion
//#region node_modules/astro/dist/core/csp/runtime.js
function deduplicateDirectiveValues(existingDirective, newDirective) {
	const [directiveName, ...existingValues] = existingDirective.split(/\s+/).filter(Boolean);
	const [newDirectiveName, ...newValues] = newDirective.split(/\s+/).filter(Boolean);
	if (directiveName !== newDirectiveName) return;
	return `${directiveName} ${Array.from(/* @__PURE__ */ new Set([...existingValues, ...newValues])).join(" ")}`;
}
function pushDirective(directives, newDirective) {
	if (directives.length === 0) return [newDirective];
	const finalDirectives = [];
	let matched = false;
	for (const directive of directives) {
		if (matched) {
			finalDirectives.push(directive);
			continue;
		}
		const result = deduplicateDirectiveValues(directive, newDirective);
		if (result) {
			finalDirectives.push(result);
			matched = true;
		} else finalDirectives.push(directive);
	}
	if (!matched) finalDirectives.push(newDirective);
	return finalDirectives;
}
//#endregion
//#region node_modules/astro/dist/i18n/fallback.js
function computeFallbackRoute(options) {
	const { pathname, responseStatus, fallback, fallbackType, locales, defaultLocale, strategy, base } = options;
	if (responseStatus !== 404) return { type: "none" };
	if (!fallback || Object.keys(fallback).length === 0) return { type: "none" };
	const urlLocale = pathname.split("/").find((segment) => {
		for (const locale of locales) if (typeof locale === "string") {
			if (locale === segment) return true;
		} else if (locale.path === segment) return true;
		return false;
	});
	if (!urlLocale) return { type: "none" };
	if (!Object.keys(fallback).includes(urlLocale)) return { type: "none" };
	const fallbackLocale = fallback[urlLocale];
	const pathFallbackLocale = getPathByLocale(fallbackLocale, locales);
	let newPathname;
	if (pathFallbackLocale === defaultLocale && strategy === "pathname-prefix-other-locales") if (pathname.includes(`${base}`)) newPathname = pathname.replace(`/${urlLocale}`, ``);
	else newPathname = pathname.replace(`/${urlLocale}`, `/`);
	else newPathname = pathname.replace(`/${urlLocale}`, `/${pathFallbackLocale}`);
	return {
		type: fallbackType,
		pathname: newPathname
	};
}
//#endregion
//#region node_modules/astro/dist/i18n/path.js
function pathHasLocale(path, locales) {
	const segments = path.split("/").map(normalizeThePath);
	for (const segment of segments) for (const locale of locales) if (typeof locale === "string") {
		if (normalizeTheLocale(segment) === normalizeTheLocale(locale)) return true;
	} else if (segment === locale.path) return true;
	return false;
}
function normalizeTheLocale(locale) {
	return locale.replaceAll("_", "-").toLowerCase();
}
function normalizeThePath(path) {
	return path.endsWith(".html") ? path.slice(0, -5) : path;
}
//#endregion
//#region node_modules/astro/dist/i18n/router.js
var I18nRouter = class {
	#strategy;
	#defaultLocale;
	#locales;
	#base;
	#domains;
	constructor(options) {
		this.#strategy = options.strategy;
		this.#defaultLocale = options.defaultLocale;
		this.#locales = options.locales;
		this.#base = options.base === "/" ? "/" : removeTrailingForwardSlash(options.base || "");
		this.#domains = options.domains;
	}
	/**
	* Evaluate routing strategy for a pathname.
	* Returns decision object (not HTTP Response).
	*/
	match(pathname, context) {
		if (this.shouldSkipProcessing(pathname, context)) return { type: "continue" };
		switch (this.#strategy) {
			case "manual": return { type: "continue" };
			case "pathname-prefix-always": return this.matchPrefixAlways(pathname, context);
			case "domains-prefix-always":
				if (this.localeHasntDomain(context.currentLocale, context.currentDomain)) return { type: "continue" };
				return this.matchPrefixAlways(pathname, context);
			case "pathname-prefix-other-locales": return this.matchPrefixOtherLocales(pathname, context);
			case "domains-prefix-other-locales":
				if (this.localeHasntDomain(context.currentLocale, context.currentDomain)) return { type: "continue" };
				return this.matchPrefixOtherLocales(pathname, context);
			case "pathname-prefix-always-no-redirect": return this.matchPrefixAlwaysNoRedirect(pathname, context);
			case "domains-prefix-always-no-redirect":
				if (this.localeHasntDomain(context.currentLocale, context.currentDomain)) return { type: "continue" };
				return this.matchPrefixAlwaysNoRedirect(pathname, context);
			default: return { type: "continue" };
		}
	}
	/**
	* Check if i18n processing should be skipped for this request
	*/
	shouldSkipProcessing(pathname, context) {
		if (pathname.includes("/404") || pathname.includes("/500")) return true;
		if (pathname.includes("/_server-islands/")) return true;
		if (context.isReroute) return true;
		if (context.routeType && context.routeType !== "page" && context.routeType !== "fallback") return true;
		return false;
	}
	/**
	* Strategy: pathname-prefix-always
	* All locales must have a prefix, including the default locale.
	*/
	matchPrefixAlways(pathname, _context) {
		if (pathname === this.#base + "/" || pathname === this.#base) return {
			type: "redirect",
			location: `${this.#base === "/" ? "" : this.#base}/${this.#defaultLocale}`
		};
		if (!pathHasLocale(pathname, this.#locales)) return { type: "notFound" };
		return { type: "continue" };
	}
	/**
	* Strategy: pathname-prefix-other-locales
	* Default locale has no prefix, other locales must have a prefix.
	*/
	matchPrefixOtherLocales(pathname, _context) {
		let pathnameContainsDefaultLocale = false;
		for (const segment of pathname.split("/")) if (normalizeTheLocale(segment) === normalizeTheLocale(this.#defaultLocale)) {
			pathnameContainsDefaultLocale = true;
			break;
		}
		if (pathnameContainsDefaultLocale) return {
			type: "notFound",
			location: pathname.replace(`/${this.#defaultLocale}`, "")
		};
		return { type: "continue" };
	}
	/**
	* Strategy: pathname-prefix-always-no-redirect
	* Like prefix-always but allows root to serve instead of redirecting
	*/
	matchPrefixAlwaysNoRedirect(pathname, _context) {
		if (pathname === this.#base + "/" || pathname === this.#base) return { type: "continue" };
		if (!pathHasLocale(pathname, this.#locales)) return { type: "notFound" };
		return { type: "continue" };
	}
	/**
	* Check if the current locale doesn't belong to the configured domain.
	* Used for domain-based routing strategies.
	*/
	localeHasntDomain(currentLocale, currentDomain) {
		if (!this.#domains || !currentDomain) return false;
		if (!currentLocale) return false;
		const localesForDomain = this.#domains[currentDomain];
		if (!localesForDomain) return true;
		return !localesForDomain.includes(currentLocale);
	}
};
//#endregion
//#region node_modules/astro/dist/core/i18n/handler.js
var I18n = class {
	#i18n;
	#base;
	#trailingSlash;
	#format;
	#router;
	constructor(i18n, base, trailingSlash, format) {
		this.#i18n = i18n;
		this.#base = base;
		this.#trailingSlash = trailingSlash;
		this.#format = format;
		this.#router = new I18nRouter({
			strategy: i18n.strategy,
			defaultLocale: i18n.defaultLocale,
			locales: i18n.locales,
			base,
			domains: i18n.domainLookupTable ? Object.keys(i18n.domainLookupTable).reduce((acc, domain) => {
				const locale = i18n.domainLookupTable[domain];
				if (!acc[domain]) acc[domain] = [];
				acc[domain].push(locale);
				return acc;
			}, {}) : void 0
		});
	}
	async finalize(state, response) {
		state.pipeline.usedFeatures |= PipelineFeatures.i18n;
		const i18n = this.#i18n;
		if (state.skipErrorReroute && typeof i18n.fallback === "undefined") return response;
		if (state.responseRouteType !== "page" && state.responseRouteType !== "fallback") return response;
		const url = state.url;
		const currentLocale = state.computeCurrentLocale();
		const isPrerendered = state.routeData.prerender;
		const routerContext = {
			currentLocale,
			currentDomain: url.hostname,
			routeType: state.responseRouteType,
			isReroute: false
		};
		const routeDecision = this.#router.match(url.pathname, routerContext);
		switch (routeDecision.type) {
			case "redirect": {
				let location = routeDecision.location;
				if (shouldAppendForwardSlash(this.#trailingSlash, this.#format)) location = appendForwardSlash(location);
				return new Response(null, {
					status: routeDecision.status ?? 302,
					headers: { Location: location }
				});
			}
			case "notFound": {
				if (isPrerendered) {
					const prerenderedRes = new Response(response.body, {
						status: 404,
						headers: response.headers
					});
					state.skipErrorReroute = true;
					if (routeDecision.location) prerenderedRes.headers.set("Location", routeDecision.location);
					return prerenderedRes;
				}
				const headers = new Headers();
				if (routeDecision.location) headers.set("Location", routeDecision.location);
				return new Response(null, {
					status: 404,
					headers
				});
			}
			case "continue": break;
		}
		if (i18n.fallback && i18n.fallbackType) {
			const effectiveStatus = state.responseRouteType === "fallback" ? 404 : response.status;
			const fallbackDecision = computeFallbackRoute({
				pathname: url.pathname,
				responseStatus: effectiveStatus,
				currentLocale,
				fallback: i18n.fallback,
				fallbackType: i18n.fallbackType,
				locales: i18n.locales,
				defaultLocale: i18n.defaultLocale,
				strategy: i18n.strategy,
				base: this.#base
			});
			switch (fallbackDecision.type) {
				case "redirect": return new Response(null, {
					status: 302,
					headers: { Location: fallbackDecision.pathname + url.search }
				});
				case "rewrite": return await state.rewrite(fallbackDecision.pathname + url.search);
				case "none": break;
			}
		}
		return response;
	}
};
//#endregion
//#region node_modules/astro/dist/i18n/index.js
function getPathByLocale(locale, locales) {
	for (const loopLocale of locales) if (typeof loopLocale === "string") {
		if (loopLocale === locale) return loopLocale;
	} else for (const code of loopLocale.codes) if (code === locale) return loopLocale.path;
	throw new AstroError(i18nNoLocaleFoundInPath);
}
function getAllCodes(locales) {
	const result = [];
	for (const loopLocale of locales) if (typeof loopLocale === "string") result.push(loopLocale);
	else result.push(...loopLocale.codes);
	return result;
}
//#endregion
//#region node_modules/astro/dist/i18n/utils.js
function parseLocale(header) {
	if (header === "*") return [{
		locale: header,
		qualityValue: void 0
	}];
	const result = [];
	const localeValues = header.split(",").map((str) => str.trim());
	for (const localeValue of localeValues) {
		const split = localeValue.split(";").map((str) => str.trim());
		const localeName = split[0];
		const qualityValue = split[1];
		if (!split) continue;
		if (qualityValue && qualityValue.startsWith("q=")) {
			const qualityValueAsFloat = Number.parseFloat(qualityValue.slice(2));
			if (Number.isNaN(qualityValueAsFloat) || qualityValueAsFloat > 1) result.push({
				locale: localeName,
				qualityValue: void 0
			});
			else result.push({
				locale: localeName,
				qualityValue: qualityValueAsFloat
			});
		} else result.push({
			locale: localeName,
			qualityValue: void 0
		});
	}
	return result;
}
function sortAndFilterLocales(browserLocaleList, locales) {
	const normalizedLocales = getAllCodes(locales).map(normalizeTheLocale);
	return browserLocaleList.filter((browserLocale) => {
		if (browserLocale.locale !== "*") return normalizedLocales.includes(normalizeTheLocale(browserLocale.locale));
		return true;
	}).sort((a, b) => {
		if (a.qualityValue && b.qualityValue) return Math.sign(b.qualityValue - a.qualityValue);
		return 0;
	});
}
function computePreferredLocale(request, locales) {
	const acceptHeader = request.headers.get("Accept-Language");
	let result = void 0;
	if (acceptHeader) {
		const firstResult = sortAndFilterLocales(parseLocale(acceptHeader), locales).at(0);
		if (firstResult && firstResult.locale !== "*") {
			outer: for (const currentLocale of locales) if (typeof currentLocale === "string") {
				if (normalizeTheLocale(currentLocale) === normalizeTheLocale(firstResult.locale)) {
					result = currentLocale;
					break;
				}
			} else for (const currentCode of currentLocale.codes) if (normalizeTheLocale(currentCode) === normalizeTheLocale(firstResult.locale)) {
				result = currentCode;
				break outer;
			}
		}
	}
	return result;
}
function computePreferredLocaleList(request, locales) {
	const acceptHeader = request.headers.get("Accept-Language");
	let result = [];
	if (acceptHeader) {
		const browserLocaleList = sortAndFilterLocales(parseLocale(acceptHeader), locales);
		if (browserLocaleList.length === 1 && browserLocaleList.at(0).locale === "*") return getAllCodes(locales);
		else if (browserLocaleList.length > 0) {
			for (const browserLocale of browserLocaleList) for (const loopLocale of locales) if (typeof loopLocale === "string") {
				if (normalizeTheLocale(loopLocale) === normalizeTheLocale(browserLocale.locale)) result.push(loopLocale);
			} else for (const code of loopLocale.codes) if (code === browserLocale.locale) result.push(code);
		}
	}
	return result;
}
function computeCurrentLocale(pathname, locales, defaultLocale) {
	for (const segment of pathname.split("/").map(normalizeThePath)) for (const locale of locales) if (typeof locale === "string") {
		if (!segment.includes(locale)) continue;
		if (normalizeTheLocale(locale) === normalizeTheLocale(segment)) return locale;
	} else if (locale.path === segment) return locale.codes.at(0);
	else for (const code of locale.codes) if (normalizeTheLocale(code) === normalizeTheLocale(segment)) return code;
	for (const locale of locales) if (typeof locale === "string") {
		if (locale === defaultLocale) return locale;
	} else if (locale.path === defaultLocale) return locale.codes.at(0);
}
function computeCurrentLocaleFromParams(params, locales) {
	const byNormalizedCode = /* @__PURE__ */ new Map();
	const byPath = /* @__PURE__ */ new Map();
	for (const locale of locales) if (typeof locale === "string") byNormalizedCode.set(normalizeTheLocale(locale), locale);
	else {
		byPath.set(locale.path, locale.codes[0]);
		for (const code of locale.codes) byNormalizedCode.set(normalizeTheLocale(code), code);
	}
	for (const value of Object.values(params)) {
		if (!value) continue;
		const pathMatch = byPath.get(value);
		if (pathMatch) return pathMatch;
		const codeMatch = byNormalizedCode.get(normalizeTheLocale(value));
		if (codeMatch) return codeMatch;
	}
}
//#endregion
//#region node_modules/astro/dist/core/middleware/callMiddleware.js
async function callMiddleware(onRequest, apiContext, responseFunction) {
	let nextCalled = false;
	let responseFunctionPromise = void 0;
	const next = async (payload) => {
		nextCalled = true;
		responseFunctionPromise = responseFunction(apiContext, payload);
		return responseFunctionPromise;
	};
	const middlewarePromise = onRequest(apiContext, next);
	return await Promise.resolve(middlewarePromise).then(async (value) => {
		if (nextCalled) if (typeof value !== "undefined") {
			if (value instanceof Response === false) throw new AstroError(MiddlewareNotAResponse);
			return value;
		} else if (responseFunctionPromise) return responseFunctionPromise;
		else throw new AstroError(MiddlewareNotAResponse);
		else if (typeof value === "undefined") throw new AstroError(MiddlewareNoDataOrNextCalled);
		else if (value instanceof Response === false) throw new AstroError(MiddlewareNotAResponse);
		else return value;
	});
}
//#endregion
//#region node_modules/astro/dist/core/cache/runtime/noop.js
var EMPTY_OPTIONS = Object.freeze({ tags: [] });
var NoopAstroCache = class {
	enabled = false;
	set() {}
	get tags() {
		return [];
	}
	get options() {
		return EMPTY_OPTIONS;
	}
	async invalidate() {}
};
var hasWarned = false;
var DisabledAstroCache = class {
	enabled = false;
	#logger;
	constructor(logger) {
		this.#logger = logger;
	}
	#warn() {
		if (!hasWarned) {
			hasWarned = true;
			this.#logger?.warn("cache", "`cache.set()` was called but caching is not enabled. Configure a cache provider in your Astro config under `cache` to enable caching.");
		}
	}
	set() {
		this.#warn();
	}
	get tags() {
		return [];
	}
	get options() {
		return EMPTY_OPTIONS;
	}
	async invalidate() {
		throw new AstroError(CacheNotEnabled);
	}
};
//#endregion
//#region node_modules/astro/dist/core/middleware/astro-middleware.js
var AstroMiddleware = class {
	#pipeline;
	constructor(pipeline) {
		this.#pipeline = pipeline;
	}
	async handle(state, renderRouteCallback) {
		state.pipeline.usedFeatures |= PipelineFeatures.middleware;
		const pipeline = this.#pipeline;
		await state.getProps();
		const apiContext = state.getAPIContext();
		state.counter++;
		if (state.counter === 4) return new Response("Loop Detected", {
			status: 508,
			statusText: "Astro detected a loop where you tried to call the rewriting logic more than four times."
		});
		const next = async (ctx, payload) => {
			if (payload) {
				pipeline.logger.debug("router", "Called rewriting to:", payload);
				applyRewriteToState(state, payload, await pipeline.tryRewrite(payload, state.request));
			}
			return renderRouteCallback(state, ctx);
		};
		let response;
		if (state.skipMiddleware) response = await next(apiContext);
		else {
			const pipelineMiddleware = await pipeline.getMiddleware();
			response = await callMiddleware(sequence(...pipeline.internalMiddleware, pipelineMiddleware), apiContext, next);
		}
		response = this.#finalize(state, response);
		state.response = response;
		return response;
	}
	/**
	* Like `handle`, but mirrors the app-level error handling that
	* `AstroHandler` provides on the standard path, the same way
	* `PagesHandler.handleWithErrorFallback` does for `pages()`. When no
	* route matched it returns a 404 marked with `X-Astro-Error` for the
	* app's post-check; when Astro's own middleware chain throws it logs the
	* error and renders the custom `500.astro`.
	*
	* Errors surfaced through `renderRouteCallback` (the host framework's
	* `next`, e.g. host middleware mounted below `middleware()`) are
	* re-thrown instead, so the host's own error handling still runs rather
	* than being swallowed into Astro's 500 page. A sentinel tells the two
	* apart.
	*
	* Used by the composable `astro/fetch` `middleware()` entry point, where
	* there is no surrounding `AstroHandler` to supply this fallback.
	*/
	async handleWithErrorFallback(app, state, renderRouteCallback) {
		if (!state.routeData) return new Response(null, {
			status: 404,
			headers: { [ASTRO_ERROR_HEADER]: "true" }
		});
		let nextError;
		try {
			return await this.handle(state, async (s, ctx) => {
				try {
					return await renderRouteCallback(s, ctx);
				} catch (err) {
					nextError = err;
					throw err;
				}
			});
		} catch (err) {
			if (err === nextError) throw err;
			app.logger.error(null, err.stack || err.message || String(err));
			return app.renderError(state.request, {
				...state.renderOptions,
				status: 500,
				error: err,
				pathname: state.pathname
			});
		}
	}
	#finalize(state, response) {
		attachCookiesToResponse(response, state.cookies);
		return response;
	}
};
//#endregion
//#region node_modules/astro/dist/core/pages/handler.js
var EMPTY_SLOTS = Object.freeze({});
var PagesHandler = class {
	#pipeline;
	constructor(pipeline) {
		this.#pipeline = pipeline;
	}
	async handle(state, ctx) {
		const { logger, streaming } = this.#pipeline;
		state.resetResponseMetadata();
		let response;
		const componentInstance = await state.loadComponentInstance();
		switch (state.routeData.type) {
			case "endpoint":
				response = await renderEndpoint(componentInstance, ctx, state.routeData.prerender, logger, state);
				break;
			case "page": {
				const props = await state.getProps();
				const actionApiContext = state.getActionAPIContext();
				const result = await state.createResult(componentInstance, actionApiContext);
				try {
					response = await renderPage(result, componentInstance?.default, props, state.slots ?? EMPTY_SLOTS, streaming, state.routeData);
				} catch (e) {
					result.cancelled = true;
					throw e;
				}
				state.responseRouteType = "page";
				if (state.routeData.route === "/404" || state.routeData.route === "/500") state.skipErrorReroute = true;
				break;
			}
			case "redirect": return new Response(null, {
				status: 404,
				headers: { [ASTRO_ERROR_HEADER]: "true" }
			});
			case "fallback":
				state.responseRouteType = "fallback";
				return new Response(null, { status: 500 });
		}
		const responseCookies = getCookiesFromResponse(response);
		if (responseCookies) state.cookies.merge(responseCookies);
		state.response = response;
		return response;
	}
	/**
	* Like `handle`, but mirrors the app-level error handling that
	* `AstroHandler` provides on the standard path: unmatched routes
	* return a 404 marked with `X-Astro-Error` for the app's post-check
	* to render the 404 error page, and render-time errors are logged
	* and render the 500 error page instead of propagating to the host
	* framework.
	*
	* Used by the composable `astro/fetch` `pages()` entry point, where
	* there is no surrounding `AstroHandler` to supply this fallback.
	*/
	async handleWithErrorFallback(app, state) {
		if (!state.routeData) return new Response(null, {
			status: 404,
			headers: { [ASTRO_ERROR_HEADER]: "true" }
		});
		try {
			return await this.handle(state, state.getAPIContext());
		} catch (err) {
			app.logger.error(null, err.stack || err.message || String(err));
			return app.renderError(state.request, {
				...state.renderOptions,
				status: 500,
				error: err,
				pathname: state.pathname
			});
		}
	}
};
//#endregion
//#region node_modules/astro/dist/core/util/normalized-url.js
function createNormalizedUrl(requestUrl) {
	return normalizeUrl(new URL(requestUrl));
}
function normalizeUrl(url) {
	try {
		url.pathname = validateAndDecodePathname(url.pathname);
	} catch {
		try {
			url.pathname = decodeURI(url.pathname);
		} catch {}
	}
	url.pathname = collapseDuplicateSlashes(url.pathname);
	return url;
}
//#endregion
//#region node_modules/astro/dist/core/rewrites/handler.js
function applyRewriteToState(state, payload, { routeData, componentInstance, newUrl, pathname }, { mergeCookies = false } = {}) {
	const pipeline = state.pipeline;
	const oldPathname = state.pathname;
	const isI18nFallback = routeData.fallbackRoutes && routeData.fallbackRoutes.length > 0;
	if (pipeline.manifest.serverLike && !state.routeData.prerender && routeData.prerender && !isI18nFallback) throw new AstroError({
		...ForbiddenRewrite,
		message: ForbiddenRewrite.message(state.pathname, pathname, routeData.component),
		hint: ForbiddenRewrite.hint(routeData.component)
	});
	state.routeData = routeData;
	state.componentInstance = componentInstance;
	if (payload instanceof Request) state.request = payload;
	else state.request = copyRequest(newUrl, state.request, routeData.prerender, pipeline.logger, state.routeData.route);
	state.url = createNormalizedUrl(state.request.url);
	if (mergeCookies) {
		const newCookies = new AstroCookies(state.request);
		if (state.cookies) newCookies.merge(state.cookies);
		state.cookies = newCookies;
	}
	state.params = getParams(routeData, pathname);
	state.pathname = pathname;
	state.isRewriting = true;
	state.status = 200;
	setOriginPathname(state.request, oldPathname, pipeline.manifest.trailingSlash, pipeline.manifest.buildFormat);
	state.invalidateContexts();
}
var Rewrites = class {
	async execute(state, payload) {
		const pipeline = state.pipeline;
		pipeline.logger.debug("router", "Calling rewrite: ", payload);
		applyRewriteToState(state, payload, await pipeline.tryRewrite(payload, state.request), { mergeCookies: true });
		const middleware = new AstroMiddleware(pipeline);
		const pagesHandler = new PagesHandler(pipeline);
		return middleware.handle(state, pagesHandler.handle.bind(pagesHandler));
	}
};
//#endregion
//#region node_modules/astro/dist/core/routing/match.js
function matchRoute(pathname, manifest) {
	if (isRoute404(pathname)) {
		const errorRoute = manifest.routes.find((route) => isRoute404(route.route));
		if (errorRoute) return errorRoute;
	}
	if (isRoute500(pathname)) {
		const errorRoute = manifest.routes.find((route) => isRoute500(route.route));
		if (errorRoute) return errorRoute;
	}
	return manifest.routes.find((route) => {
		return route.pattern.test(pathname) || route.fallbackRoutes.some((fallbackRoute) => fallbackRoute.pattern.test(pathname));
	});
}
function isRoute404or500(route) {
	return isRoute404(route.route) || isRoute500(route.route);
}
function isRouteServerIsland(route) {
	return route.component === SERVER_ISLAND_COMPONENT;
}
//#endregion
//#region node_modules/astro/dist/core/i18n/domain.js
function computePathnameFromDomain(request, url, i18n, base, trailingSlash, logger) {
	let pathname = void 0;
	if (i18n && (i18n.strategy === "domains-prefix-always" || i18n.strategy === "domains-prefix-other-locales" || i18n.strategy === "domains-prefix-always-no-redirect")) {
		let host = request.headers.get("X-Forwarded-Host");
		let protocol = request.headers.get("X-Forwarded-Proto");
		if (protocol) protocol = protocol + ":";
		else protocol = url.protocol;
		if (!host) host = request.headers.get("Host");
		if (host && protocol) {
			host = host.split(":")[0];
			try {
				let locale;
				const hostAsUrl = new URL(`${protocol}//${host}`);
				for (const [domainKey, localeValue] of Object.entries(i18n.domainLookupTable)) {
					const domainKeyAsUrl = new URL(domainKey);
					if (hostAsUrl.host === domainKeyAsUrl.host && hostAsUrl.protocol === domainKeyAsUrl.protocol) {
						locale = localeValue;
						break;
					}
				}
				if (locale) {
					pathname = prependForwardSlash(joinPaths(normalizeTheLocale(locale), removeBase(url.pathname, base)));
					if (trailingSlash === "always") pathname = appendForwardSlash(pathname);
					else if (trailingSlash === "never") pathname = removeTrailingForwardSlash(pathname);
					else if (url.pathname.endsWith("/")) pathname = appendForwardSlash(pathname);
				}
			} catch (e) {
				logger.error("router", `Astro tried to parse ${protocol}//${host} as an URL, but it threw a parsing error. Check the X-Forwarded-Host and X-Forwarded-Proto headers.`);
				logger.error("router", `Error: ${e}`);
			}
		}
	}
	return pathname;
}
function removeBase(pathname, base) {
	pathname = collapseDuplicateLeadingSlashes(pathname);
	if (pathname.startsWith(base)) return pathname.slice(removeTrailingForwardSlash(base).length + 1);
	return pathname;
}
//#endregion
//#region node_modules/astro/dist/core/app/render-options.js
var renderOptionsSymbol = /* @__PURE__ */ Symbol.for("astro.renderOptions");
function getRenderOptions(request) {
	return Reflect.get(request, renderOptionsSymbol);
}
function setRenderOptions(request, options) {
	Reflect.set(request, renderOptionsSymbol, options);
}
//#endregion
//#region node_modules/astro/dist/core/app/validate-headers.js
function getFirstForwardedValue$1(multiValueHeader) {
	return multiValueHeader?.toString().split(",").map((e) => e.trim())[0];
}
function sanitizeHost(hostname) {
	if (!hostname) return void 0;
	if (/[/\\]/.test(hostname)) return void 0;
	return hostname;
}
function parseHost(host) {
	const parts = host.split(":");
	return {
		hostname: parts[0],
		port: parts[1]
	};
}
function matchesAllowedDomains(hostname, protocol, port, allowedDomains) {
	const urlString = `${protocol}://${port ? `${hostname}:${port}` : hostname}`;
	if (!URL.canParse(urlString)) return false;
	const testUrl = new URL(urlString);
	return allowedDomains.some((pattern) => matchPattern(testUrl, pattern));
}
function validateHost(host, protocol, allowedDomains) {
	if (!host || host.length === 0) return void 0;
	if (!allowedDomains || allowedDomains.length === 0) return void 0;
	const sanitized = sanitizeHost(host);
	if (!sanitized) return void 0;
	const { hostname, port } = parseHost(sanitized);
	if (matchesAllowedDomains(hostname, protocol, port, allowedDomains)) return sanitized;
}
function validateForwardedHeaders(forwardedProtocol, forwardedHost, forwardedPort, allowedDomains) {
	const result = {};
	if (forwardedProtocol) {
		if (allowedDomains && allowedDomains.length > 0) {
			if (allowedDomains.some((pattern) => pattern.protocol !== void 0)) try {
				const testUrl = new URL(`${forwardedProtocol}://example.com`);
				if (allowedDomains.some((pattern) => matchPattern(testUrl, { protocol: pattern.protocol }))) result.protocol = forwardedProtocol;
			} catch {}
			else if (/^https?$/.test(forwardedProtocol)) result.protocol = forwardedProtocol;
		}
	}
	if (forwardedPort && allowedDomains && allowedDomains.length > 0) {
		if (allowedDomains.some((pattern) => pattern.port !== void 0)) {
			if (allowedDomains.some((pattern) => pattern.port === forwardedPort)) result.port = forwardedPort;
		}
	}
	if (forwardedHost && forwardedHost.length > 0 && allowedDomains && allowedDomains.length > 0) {
		const protoForValidation = result.protocol || "https";
		const sanitized = sanitizeHost(forwardedHost);
		if (sanitized) {
			const { hostname, port: portFromHost } = parseHost(sanitized);
			if (matchesAllowedDomains(hostname, protoForValidation, result.port || portFromHost, allowedDomains)) result.host = sanitized;
		}
	}
	return result;
}
//#endregion
//#region node_modules/astro/dist/core/fetch/fetch-state.js
var FetchState = class {
	pipeline;
	/**
	* The request to render. Mutated during rewrites so subsequent renders
	* see the rewritten URL.
	*/
	request;
	routeData;
	/**
	* The pathname to use for routing and rendering. Starts out as the raw,
	* base-stripped, decoded pathname from the request. May be further
	* normalized by `AstroHandler` after routeData is known (in dev, when
	* the matched route has no `.html` extension, `.html` / `/index.html`
	* suffixes are stripped).
	*/
	pathname;
	/** Resolved render options (addCookieHeader, clientAddress, locals, etc.). */
	renderOptions;
	/** When the request started, used to log duration. */
	timeStart;
	/**
	* The route's loaded component module. Set before middleware runs; may
	* be swapped during in-flight rewrites from inside the middleware chain.
	*/
	componentInstance;
	/**
	* Slot overrides supplied by the container API. `undefined` for HTTP
	* requests — `PagesHandler` coalesces to `{}` on read so we don't
	* allocate an empty object per request.
	*/
	slots;
	/**
	* The `Response` produced by handlers, if any. Set after page
	* rendering or middleware completes.
	*/
	response;
	/**
	* Default HTTP status for the rendered response. Callers override
	* before rendering runs (e.g. `AstroHandler` sets this from
	* `BaseApp.getDefaultStatusCode`; error handlers set `404` / `500`).
	*/
	status = 200;
	/** Whether user middleware should be skipped for this request. */
	skipMiddleware = false;
	/**
	* Set to `true` when the request path was encoded too many times to fully
	* decode (see {@link validateAndDecodePathname}). These requests are
	* rejected with a `400` before middleware or routing run.
	*/
	invalidEncoding = false;
	/** A flag that tells the render content if the rewriting was triggered. */
	isRewriting = false;
	/** A safety net in case of loops (rewrite counter). */
	counter = 0;
	/** Cookies for this request. Created lazily on first access. */
	cookies;
	/** Route params derived from routeData + pathname. Computed lazily. */
	#params;
	get params() {
		if (!this.#params && this.routeData) this.#params = getParams(this.routeData, this.pathname);
		return this.#params;
	}
	set params(value) {
		this.#params = value;
	}
	/** Normalized URL for this request. */
	url;
	/** Client address for this request. */
	clientAddress;
	/** Whether this is a partial render (container API). */
	partial;
	/** Internal metadata about the current response route type. */
	responseRouteType;
	/** Internal flag to prevent rerouting this response to an error page. */
	skipErrorReroute = false;
	/** Whether to inject CSP meta tags. */
	shouldInjectCspMetaTags;
	/** Request-scoped locals object, shared with user middleware. */
	locals = {};
	/**
	* Memoized `props` (see `getProps`). `null` means "not yet computed"
	* — using `null` (rather than `undefined`) keeps the hidden class
	* stable and distinct from a valid-but-empty result.
	*/
	props = null;
	/** Memoized `ActionAPIContext` (see `getActionAPIContext`). */
	actionApiContext = null;
	/** Memoized `APIContext` (see `getAPIContext`). */
	apiContext = null;
	/** Registered context providers keyed by name. Lazy-initialized on first provide(). */
	#providers;
	/** Cached values from resolved providers. Lazy-initialized on first resolve(). */
	#providersResolvedValues;
	/** Cached promise for lazy component instance loading. */
	#componentInstancePromise;
	/** SSR result for the current page render. */
	result;
	/** Initial props (from container/error handler). */
	initialProps = {};
	/** Rewrites handler instance. Lazy-initialized on first rewrite(). */
	#rewrites;
	/** Memoized Astro page partial. */
	#astroPagePartial;
	/**
	* Locale-prefixed pathname derived from the Host header for domain-based
	* i18n routing (e.g. `/en/boats/1/foo`), or `undefined` when the request
	* isn't served from a locale-mapped domain. When set, `this.pathname` is
	* derived from it so locale/param resolution match the route pattern.
	*/
	#domainPathname;
	/** Memoized current locale. */
	#currentLocale;
	/** Memoized preferred locale. */
	#preferredLocale;
	/** Memoized preferred locale list. */
	#preferredLocaleList;
	constructor(pipeline, request, options) {
		this.pipeline = pipeline;
		this.request = request;
		options ??= getRenderOptions(request);
		this.routeData = options?.routeData;
		this.renderOptions = options ?? {
			addCookieHeader: false,
			clientAddress: void 0,
			locals: void 0,
			prerenderedErrorPageFetch: fetch,
			routeData: void 0,
			waitUntil: void 0
		};
		this.componentInstance = void 0;
		this.slots = void 0;
		const url = new URL(request.url);
		const domainPathname = computePathnameFromDomain(request, url, pipeline.manifest.i18n, pipeline.manifest.base, pipeline.manifest.trailingSlash, pipeline.logger);
		if (domainPathname) {
			this.#domainPathname = domainPathname;
			try {
				this.pathname = decodeURI(domainPathname);
			} catch {
				this.pathname = domainPathname;
			}
		} else this.pathname = this.#computePathname(url);
		this.timeStart = performance.now();
		this.clientAddress = options?.clientAddress;
		this.locals = options?.locals ?? {};
		this.url = normalizeUrl(url);
		this.cookies = new AstroCookies(request);
		if (pipeline.manifest.allowedDomains && pipeline.manifest.allowedDomains.length > 0 && !this.routeData?.prerender) this.#applyForwardedHeaders();
		if (!Reflect.get(this.request, originPathnameSymbol)) setOriginPathname(this.request, this.pathname, pipeline.manifest.trailingSlash, pipeline.manifest.buildFormat);
		this.#resolveRouteData();
	}
	/**
	* Triggers a rewrite. Delegates to the Rewrites handler.
	*/
	rewrite(payload) {
		return (this.#rewrites ??= new Rewrites()).execute(this, payload);
	}
	/**
	* Creates the SSR result for the current page render.
	*/
	async createResult(mod, ctx) {
		const pipeline = this.pipeline;
		const { clientDirectives, inlinedScripts, compressHTML, manifest, renderers, resolve } = pipeline;
		const routeData = this.routeData;
		const { links, scripts, styles } = await pipeline.headElements(routeData);
		const extraStyleHashes = [];
		const extraScriptHashes = [];
		const shouldInjectCspMetaTags = this.shouldInjectCspMetaTags ?? manifest.shouldInjectCspMetaTags;
		const cspAlgorithm = manifest.csp?.algorithm ?? "SHA-256";
		if (shouldInjectCspMetaTags) {
			for (const style of styles) extraStyleHashes.push(await generateCspDigest(style.children, cspAlgorithm));
			for (const script of scripts) extraScriptHashes.push(await generateCspDigest(script.children, cspAlgorithm));
		}
		const componentMetadata = await pipeline.componentMetadata(routeData) ?? manifest.componentMetadata;
		const headers = new Headers({ "Content-Type": "text/html" });
		const partial = typeof this.partial === "boolean" ? this.partial : Boolean(mod.partial);
		const actionResult = hasActionPayload(this.locals) ? deserializeActionResult(this.locals._actionPayload.actionResult) : void 0;
		const status = this.status;
		const response = {
			status: actionResult?.error ? actionResult?.error.status : status,
			statusText: actionResult?.error ? actionResult?.error.type : "OK",
			get headers() {
				return headers;
			},
			set headers(_) {
				throw new AstroError(AstroResponseHeadersReassigned);
			}
		};
		const state = this;
		const result = {
			base: manifest.base,
			userAssetsBase: manifest.userAssetsBase,
			cancelled: false,
			clientDirectives,
			inlinedScripts,
			componentMetadata,
			compressHTML,
			cookies: this.cookies,
			createAstro: (props, slots) => state.createAstro(result, props, slots, ctx),
			links,
			params: this.params,
			partial,
			pathname: this.pathname,
			renderers,
			resolve,
			response,
			request: this.request,
			scripts,
			styles,
			actionResult,
			async getServerIslandNameMap() {
				return (await pipeline.getServerIslands()).serverIslandNameMap ?? /* @__PURE__ */ new Map();
			},
			key: manifest.key,
			trailingSlash: manifest.trailingSlash,
			_metadata: {
				hasHydrationScript: false,
				rendererSpecificHydrationScripts: /* @__PURE__ */ new Set(),
				hasRenderedHead: false,
				renderedScripts: /* @__PURE__ */ new Set(),
				hasDirectives: /* @__PURE__ */ new Set(),
				hasRenderedServerIslandRuntime: false,
				headInTree: false,
				extraHead: [],
				extraStyleHashes,
				extraScriptHashes,
				propagators: /* @__PURE__ */ new Set(),
				templateDepth: 0
			},
			cspDestination: manifest.csp?.cspDestination ?? (routeData.prerender ? "meta" : "header"),
			shouldInjectCspMetaTags,
			cspAlgorithm,
			scriptHashes: manifest.csp?.scriptHashes ? [...manifest.csp.scriptHashes] : [],
			scriptResources: manifest.csp?.scriptResources ? [...manifest.csp.scriptResources] : [],
			styleHashes: manifest.csp?.styleHashes ? [...manifest.csp.styleHashes] : [],
			styleResources: manifest.csp?.styleResources ? [...manifest.csp.styleResources] : [],
			directives: manifest.csp?.directives ? [...manifest.csp.directives] : [],
			isStrictDynamic: manifest.csp?.isStrictDynamic ?? false,
			internalFetchHeaders: manifest.internalFetchHeaders
		};
		this.result = result;
		return result;
	}
	/**
	* Creates the Astro global object for a component render.
	*/
	createAstro(result, props, slotValues, apiContext) {
		let astroPagePartial;
		if (this.isRewriting) this.#astroPagePartial = this.createAstroPagePartial(result, apiContext);
		this.#astroPagePartial ??= this.createAstroPagePartial(result, apiContext);
		astroPagePartial = this.#astroPagePartial;
		const astroComponentPartial = {
			props,
			self: null
		};
		const Astro = Object.assign(Object.create(astroPagePartial), astroComponentPartial);
		let _slots;
		Object.defineProperty(Astro, "slots", { get: () => {
			if (!_slots) _slots = new Slots(result, slotValues, this.pipeline.logger);
			return _slots;
		} });
		return Astro;
	}
	/**
	* Creates the Astro page-level partial (prototype for Astro global).
	*/
	createAstroPagePartial(result, apiContext) {
		const state = this;
		const { cookies, locals, params, pipeline, url } = this;
		const { response } = result;
		const redirect = (path, status = 302) => {
			if (state.request[responseSentSymbol$1]) throw new AstroError({ ...ResponseSentError });
			return new Response(null, {
				status,
				headers: { Location: path }
			});
		};
		const rewrite = async (reroutePayload) => {
			return await state.rewrite(reroutePayload);
		};
		const callAction = createCallAction(apiContext);
		const partial = {
			generator: ASTRO_GENERATOR,
			routePattern: this.routeData.route,
			isPrerendered: this.routeData.prerender,
			cookies,
			get clientAddress() {
				return state.getClientAddress();
			},
			get currentLocale() {
				return state.computeCurrentLocale();
			},
			params,
			get preferredLocale() {
				return state.computePreferredLocale();
			},
			get preferredLocaleList() {
				return state.computePreferredLocaleList();
			},
			locals,
			redirect,
			rewrite,
			request: this.request,
			response,
			site: pipeline.site,
			getActionResult: createGetActionResult(locals),
			get callAction() {
				return callAction;
			},
			url,
			get originPathname() {
				return getOriginPathname(state.request);
			},
			get csp() {
				return state.getCsp();
			},
			get logger() {
				return {
					info(msg) {
						pipeline.logger.info(null, msg);
					},
					warn(msg) {
						pipeline.logger.warn(null, msg);
					},
					error(msg) {
						pipeline.logger.error(null, msg);
					}
				};
			}
		};
		this.defineProviderGetters(partial);
		return partial;
	}
	getClientAddress() {
		const { pipeline, clientAddress } = this;
		const routeData = this.routeData;
		if (routeData.prerender) throw new AstroError({
			...PrerenderClientAddressNotAvailable,
			message: PrerenderClientAddressNotAvailable.message(routeData.component)
		});
		if (clientAddress) return clientAddress;
		if (pipeline.adapterName) throw new AstroError({
			...ClientAddressNotAvailable,
			message: ClientAddressNotAvailable.message(pipeline.adapterName)
		});
		throw new AstroError(StaticClientAddressNotAvailable);
	}
	getCookies() {
		return this.cookies;
	}
	getCsp() {
		const state = this;
		const { pipeline } = this;
		if (!pipeline.manifest.csp) {
			if (pipeline.runtimeMode === "production") pipeline.logger.warn("csp", `context.csp was used when rendering the route ${s.green(state.routeData.route)}, but CSP was not configured. For more information, see https://docs.astro.build/en/reference/configuration-reference/#securitycsp`);
			return;
		}
		return {
			insertDirective(payload) {
				if (state.result) state.result.directives = pushDirective(state.result.directives, payload);
			},
			insertScriptResource(resource) {
				state.result?.scriptResources.push(resource);
			},
			insertStyleResource(resource) {
				state.result?.styleResources.push(resource);
			},
			insertStyleHash(hash) {
				state.result?.styleHashes.push(hash);
			},
			insertScriptHash(hash) {
				state.result?.scriptHashes.push(hash);
			}
		};
	}
	computeCurrentLocale() {
		const { url, pipeline: { i18n }, routeData } = this;
		if (!i18n || !routeData) return;
		const { defaultLocale, locales, strategy } = i18n;
		const fallbackTo = strategy === "pathname-prefix-other-locales" || strategy === "domains-prefix-other-locales" ? defaultLocale : void 0;
		if (this.#currentLocale) return this.#currentLocale;
		let computedLocale;
		if (isRouteServerIsland(routeData)) {
			let referer = this.request.headers.get("referer");
			if (referer) {
				if (URL.canParse(referer)) referer = new URL(referer).pathname;
				computedLocale = computeCurrentLocale(referer, locales, defaultLocale);
			}
		} else {
			let pathname = routeData.pathname;
			if (this.#domainPathname) pathname = this.pathname;
			else if (url && !routeData.pattern.test(url.pathname)) {
				for (const fallbackRoute of routeData.fallbackRoutes) if (fallbackRoute.pattern.test(url.pathname)) {
					pathname = fallbackRoute.pathname;
					break;
				}
			}
			pathname = pathname && !isRoute404or500(routeData) ? pathname : url.pathname ?? this.pathname;
			computedLocale = computeCurrentLocale(pathname, locales, defaultLocale);
			if (routeData.params.length > 0) {
				const localeFromParams = computeCurrentLocaleFromParams(this.params, locales);
				if (localeFromParams) computedLocale = localeFromParams;
			}
		}
		this.#currentLocale = computedLocale ?? fallbackTo;
		return this.#currentLocale;
	}
	computePreferredLocale() {
		const { pipeline: { i18n }, request } = this;
		if (!i18n) return;
		return this.#preferredLocale ??= computePreferredLocale(request, i18n.locales);
	}
	computePreferredLocaleList() {
		const { pipeline: { i18n }, request } = this;
		if (!i18n) return;
		return this.#preferredLocaleList ??= computePreferredLocaleList(request, i18n.locales);
	}
	/**
	* Lazily loads the route's component module. Returns the cached
	* instance if already loaded. The promise is cached so concurrent
	* callers share the same load.
	*/
	async loadComponentInstance() {
		if (this.componentInstance) return this.componentInstance;
		if (this.#componentInstancePromise) return this.#componentInstancePromise;
		this.#componentInstancePromise = this.pipeline.getComponentByRoute(this.routeData).then((mod) => {
			this.componentInstance = mod;
			return mod;
		});
		return this.#componentInstancePromise;
	}
	/**
	* Registers a context provider under the given key. Handlers call
	* this to contribute values to the request context (e.g. sessions).
	* The `create` factory is called lazily on the first `resolve(key)`.
	*/
	provide(key, provider) {
		(this.#providers ??= /* @__PURE__ */ new Map()).set(key, provider);
	}
	/**
	* Lazily resolves a provider registered under `key`. Calls
	* `provider.create()` on first access and caches the result.
	* Returns `undefined` if no provider was registered for the key.
	*/
	resolve(key) {
		if (this.#providersResolvedValues?.has(key)) return this.#providersResolvedValues.get(key);
		const provider = this.#providers?.get(key);
		if (!provider) return void 0;
		const value = provider.create();
		(this.#providersResolvedValues ??= /* @__PURE__ */ new Map()).set(key, value);
		return value;
	}
	/**
	* Runs all registered `finalize` callbacks. Should be called after
	* the response is produced, typically in a `finally` block.
	*
	* Returns synchronously (no promise allocation) when nothing needs
	* finalizing — important for the hot path where sessions are not used.
	*/
	finalizeAll() {
		if (!this.#providersResolvedValues || this.#providersResolvedValues.size === 0) return;
		let chain;
		for (const [key, provider] of this.#providers) if (provider.finalize && this.#providersResolvedValues.has(key)) {
			const result = provider.finalize(this.#providersResolvedValues.get(key));
			if (result) chain = chain ? chain.then(() => result) : result;
		}
		return chain;
	}
	/**
	* Adds lazy getters to `target` for each registered provider key.
	* Used by context creation (APIContext, Astro global) so that
	* provider values like `session` and `cache` appear as properties
	* without hard-coding the keys.
	*
	* Always defines a `session` getter (returning `undefined` when no
	* provider is registered) so `ctx.session` / `Astro.session` is a
	* present property regardless of whether the sessions handler was
	* included in the pipeline.
	*/
	defineProviderGetters(target) {
		const state = this;
		if (this.#providers) for (const key of this.#providers.keys()) Object.defineProperty(target, key, {
			get: () => state.resolve(key),
			enumerable: true,
			configurable: true
		});
		if (!this.#providers?.has("session")) {
			let warned = false;
			Object.defineProperty(target, "session", {
				get() {
					if (!warned) {
						warned = true;
						state.pipeline.logger.warn("session", "`Astro.session` was accessed but no session storage is configured. Either configure the storage manually or use an adapter that provides session storage. For more information, see https://docs.astro.build/en/guides/sessions/");
					}
				},
				enumerable: true,
				configurable: true
			});
		}
	}
	/**
	* Resolves the route to use for this request and stores it on
	* `this.routeData`. If the adapter (or the dev server) provided a
	* `routeData` via render options it's already set and this is a
	* no-op. Otherwise we use the app's synchronous route matcher and
	* fall back to a `404.astro` route so middleware can still run.
	*
	* Called eagerly from the constructor so individual handlers
	* (actions, pages, middleware, etc.) always see a resolved route
	* without the caller needing an extra setup step.
	*
	* Once routeData is known, finalizes `this.pathname`: in dev, if the
	* matched route has no `.html` extension, strip `.html` / `/index.html`
	* suffixes so the rendering pipeline sees the canonical pathname.
	*/
	/**
	* Strip `.html` / `/index.html` suffixes from the pathname so the
	* rendering pipeline sees the canonical route path. Only applies to
	* page routes where `.html` is framework-injected. Endpoint routes
	* preserve `.html` because any such suffix is user-provided (e.g.
	* from `getStaticPaths` params). Skipped when the matched route
	* itself has an `.html` extension in its definition.
	*/
	#stripHtmlExtension() {
		if (this.routeData && this.routeData.type === "page" && !routeHasHtmlExtension(this.routeData)) this.pathname = this.pathname.replace(/\/index\.html$/, "/").replace(/\.html$/, "");
	}
	#resolveRouteData() {
		const pipeline = this.pipeline;
		if (this.routeData) {
			this.#stripHtmlExtension();
			return;
		}
		const matched = pipeline.matchRoute(this.pathname);
		if (matched && matched.prerender && pipeline.manifest.serverLike) if (matched.params.length > 0) {
			const allMatches = pipeline.matchAllRoutes(this.pathname);
			this.routeData = allMatches.find((r) => !r.prerender);
		} else this.routeData = void 0;
		else this.routeData = matched;
		pipeline.logger.debug("router", "Astro matched the following route for " + this.request.url);
		pipeline.logger.debug("router", "RouteData:\n" + this.routeData);
		if (!this.routeData) {
			const custom404 = getCustom404Route(pipeline.manifestData);
			if (custom404 && !custom404.prerender) this.routeData = custom404;
		}
		if (!this.routeData) {
			pipeline.logger.debug("router", "Astro hasn't found routes that match " + this.request.url);
			pipeline.logger.debug("router", "Here's the available routes:\n", pipeline.manifestData);
			return;
		}
		this.#stripHtmlExtension();
	}
	/**
	* Strips the pipeline's base from the request URL, prepends a forward
	* slash, and decodes the pathname. Falls back to the raw (not decoded)
	* pathname if `decodeURI` throws.
	*
	* Mirrors `BaseApp.removeBase`, including the
	* `collapseDuplicateLeadingSlashes` fix that prevents middleware
	* authorization bypass when the URL starts with `//`.
	*/
	#computePathname(url) {
		let pathname = collapseDuplicateLeadingSlashes(url.pathname);
		const base = this.pipeline.manifest.base;
		if (pathname.startsWith(base)) {
			const baseWithoutTrailingSlash = removeTrailingForwardSlash(base);
			pathname = pathname.slice(baseWithoutTrailingSlash.length + 1);
		}
		pathname = prependForwardSlash(pathname);
		try {
			return validateAndDecodePathname(pathname);
		} catch (e) {
			if (e instanceof MultiLevelEncodingError) {
				this.invalidEncoding = true;
				return pathname;
			}
			this.pipeline.logger.error(null, e.toString());
			return pathname;
		}
	}
	/**
	* Reads X-Forwarded-Proto, X-Forwarded-Host, and X-Forwarded-Port
	* from the request headers, validates them against the manifest's
	* `allowedDomains`, and updates `this.url` accordingly. Also resolves
	* `clientAddress` from X-Forwarded-For when the host is trusted.
	*
	* Only called when `allowedDomains` is configured — without it,
	* forwarded headers are never trusted.
	*/
	#applyForwardedHeaders() {
		const headers = this.request.headers;
		const allowedDomains = this.pipeline.manifest.allowedDomains;
		const validated = validateForwardedHeaders(getFirstForwardedValue$1(headers.get("x-forwarded-proto") ?? void 0), getFirstForwardedValue$1(headers.get("x-forwarded-host") ?? void 0), getFirstForwardedValue$1(headers.get("x-forwarded-port") ?? void 0), allowedDomains);
		if (!validated.protocol && !validated.host && !validated.port) return;
		if (validated.protocol) this.url.protocol = validated.protocol + ":";
		if (validated.host) {
			const colonIdx = validated.host.indexOf(":");
			if (colonIdx !== -1) {
				this.url.hostname = validated.host.slice(0, colonIdx);
				this.url.port = validated.host.slice(colonIdx + 1);
			} else {
				this.url.hostname = validated.host;
				this.url.port = "";
			}
		}
		if (validated.port) this.url.port = validated.port;
		if (validated.host !== void 0 && !this.clientAddress) {
			const forwardedFor = getFirstForwardedValue$1(this.request.headers.get("x-forwarded-for") ?? void 0);
			if (forwardedFor) this.clientAddress = forwardedFor;
		}
		const oldRequest = this.request;
		this.request = new Request(this.url, oldRequest);
		const app = Reflect.get(oldRequest, appSymbol);
		if (app !== void 0) Reflect.set(this.request, appSymbol, app);
	}
	/**
	* Returns the resolved `props` for this render, computing them lazily
	* from the route + component module on first access. If the
	* `initialProps` already carries user-supplied props (e.g. the
	* container API) those are used verbatim.
	*/
	async getProps() {
		if (this.props !== null) return this.props;
		if (Object.keys(this.initialProps).length > 0) {
			this.props = this.initialProps;
			return this.props;
		}
		const pipeline = this.pipeline;
		const mod = await this.loadComponentInstance();
		this.props = await getProps({
			mod,
			routeData: this.routeData,
			routeCache: pipeline.routeCache,
			pathname: this.pathname,
			logger: pipeline.logger,
			serverLike: pipeline.manifest.serverLike,
			base: pipeline.manifest.base,
			trailingSlash: pipeline.manifest.trailingSlash
		});
		return this.props;
	}
	/**
	* Returns the `ActionAPIContext` for this render, creating it lazily.
	* Used by middleware, actions, and page dispatch.
	*/
	getActionAPIContext() {
		if (this.actionApiContext !== null) return this.actionApiContext;
		const state = this;
		const ctx = {
			get cookies() {
				return state.cookies;
			},
			routePattern: this.routeData.route,
			isPrerendered: this.routeData.prerender,
			get clientAddress() {
				return state.getClientAddress();
			},
			get currentLocale() {
				return state.computeCurrentLocale();
			},
			generator: ASTRO_GENERATOR,
			get locals() {
				return state.locals;
			},
			set locals(_) {
				throw new AstroError(LocalsReassigned);
			},
			params: this.params,
			get preferredLocale() {
				return state.computePreferredLocale();
			},
			get preferredLocaleList() {
				return state.computePreferredLocaleList();
			},
			request: this.request,
			site: this.pipeline.site,
			url: this.url,
			get originPathname() {
				return getOriginPathname(state.request);
			},
			get csp() {
				return state.getCsp();
			},
			get logger() {
				return {
					info(msg) {
						state.pipeline.logger.info(null, msg);
					},
					warn(msg) {
						state.pipeline.logger.warn(null, msg);
					},
					error(msg) {
						state.pipeline.logger.error(null, msg);
					}
				};
			}
		};
		this.defineProviderGetters(ctx);
		this.actionApiContext = ctx;
		return this.actionApiContext;
	}
	/**
	* Returns the `APIContext` for this render, creating it lazily from
	* the memoized props + action context.
	*
	* Callers must ensure `getProps()` has resolved at least once before
	* calling this.
	*/
	getAPIContext() {
		if (this.apiContext !== null) return this.apiContext;
		const actionApiContext = this.getActionAPIContext();
		const state = this;
		const redirect = (path, status = 302) => new Response(null, {
			status,
			headers: { Location: path }
		});
		const rewrite = async (reroutePayload) => {
			return await state.rewrite(reroutePayload);
		};
		Reflect.set(actionApiContext, pipelineSymbol, this.pipeline);
		actionApiContext[fetchStateSymbol] = this;
		this.apiContext = Object.assign(actionApiContext, {
			props: this.props,
			redirect,
			rewrite,
			getActionResult: createGetActionResult(actionApiContext.locals),
			callAction: createCallAction(actionApiContext)
		});
		return this.apiContext;
	}
	/**
	* Invalidates the cached `APIContext` so the next `getAPIContext()`
	* call re-derives it from the (possibly mutated) state. Used
	* after an in-flight rewrite swaps the route / request / params.
	*/
	invalidateContexts() {
		this.props = null;
		this.actionApiContext = null;
		this.apiContext = null;
	}
	resetResponseMetadata() {
		this.responseRouteType = void 0;
		this.skipErrorReroute = false;
	}
};
//#endregion
//#region node_modules/astro/dist/actions/handler.js
var ActionHandler = class {
	/**
	* Run action handling for the current request. Expects the APIContext
	* that is already being used by the render pipeline.
	*
	* Returns a `Response` when the action fully handles the request (RPC),
	* or `undefined` when the caller should continue processing the
	* request (form actions or non-action requests).
	*/
	handle(apiContext, state) {
		state.pipeline.usedFeatures |= PipelineFeatures.actions;
		if (apiContext.isPrerendered) return;
		const { action, setActionResult } = getActionContext(apiContext);
		if (!action) return;
		return this.#executeAction(action, setActionResult);
	}
	async #executeAction(action, setActionResult) {
		const serialized = serializeActionResult(await action.handler());
		if (action.calledFrom === "rpc") {
			if (serialized.type === "empty") return new Response(null, { status: serialized.status });
			return new Response(serialized.body, {
				status: serialized.status,
				headers: { "Content-Type": serialized.contentType }
			});
		}
		setActionResult(action.name, serialized);
	}
};
//#endregion
//#region node_modules/astro/dist/core/app/prepare-response.js
function prepareResponse(response, { addCookieHeader }) {
	if (addCookieHeader) for (const setCookieHeaderValue of getSetCookiesFromResponse(response)) response.headers.append("set-cookie", setCookieHeaderValue);
	Reflect.set(response, responseSentSymbol$1, true);
}
//#endregion
//#region node_modules/astro/dist/core/routing/3xx.js
function redirectTemplate({ status, absoluteLocation, relativeLocation, from }) {
	const delay = status === 302 ? 2 : 0;
	const rel = escape(String(relativeLocation));
	return `<!doctype html>
<title>Redirecting to: ${rel}</title>
<meta http-equiv="refresh" content="${delay};url=${rel}">
<meta name="robots" content="noindex">
<link rel="canonical" href="${escape(String(absoluteLocation))}">
<body>
	<a href="${rel}">Redirecting ${from ? `from <code>${escape(from)}</code> ` : ""}to <code>${rel}</code></a>
</body>`;
}
//#endregion
//#region node_modules/astro/dist/core/routing/trailing-slash-handler.js
var TrailingSlashHandler = class {
	#app;
	constructor(app) {
		this.#app = app;
	}
	/**
	* Returns a redirect `Response` if the request pathname needs
	* normalization, or `undefined` if no redirect is required.
	*/
	handle(state) {
		const url = new URL(state.request.url);
		const redirect = this.#redirectTrailingSlash(url.pathname);
		if (redirect === url.pathname) return;
		const addCookieHeader = state.renderOptions.addCookieHeader;
		const status = state.request.method === "GET" ? 301 : 308;
		const response = new Response(redirectTemplate({
			status,
			relativeLocation: url.pathname,
			absoluteLocation: redirect,
			from: state.request.url
		}), {
			status,
			headers: { location: redirect + url.search }
		});
		prepareResponse(response, { addCookieHeader });
		return response;
	}
	#redirectTrailingSlash(pathname) {
		const { trailingSlash } = this.#app.manifest;
		if (pathname === "/" || isInternalPath(pathname)) return pathname;
		const path = collapseDuplicateTrailingSlashes(pathname, trailingSlash !== "never");
		if (path !== pathname) return path;
		if (trailingSlash === "ignore") return pathname;
		if (trailingSlash === "always" && !hasFileExtension(pathname)) return appendForwardSlash(pathname);
		if (trailingSlash === "never") return removeTrailingForwardSlash(pathname);
		return pathname;
	}
};
//#endregion
//#region node_modules/astro/dist/core/cache/runtime/utils.js
function defaultSetHeaders(options) {
	const headers = new Headers();
	const directives = [];
	if (options.maxAge !== void 0) directives.push(`max-age=${options.maxAge}`);
	if (options.swr !== void 0) directives.push(`stale-while-revalidate=${options.swr}`);
	if (directives.length > 0) headers.set("CDN-Cache-Control", directives.join(", "));
	if (options.tags && options.tags.length > 0) headers.set("Cache-Tag", options.tags.join(", "));
	if (options.lastModified) headers.set("Last-Modified", options.lastModified.toUTCString());
	if (options.etag) headers.set("ETag", options.etag);
	return headers;
}
function isLiveDataEntry(value) {
	return value != null && typeof value === "object" && "id" in value && "data" in value && "cacheHint" in value;
}
//#endregion
//#region node_modules/astro/dist/core/cache/runtime/cache.js
var APPLY_HEADERS = /* @__PURE__ */ Symbol.for("astro:cache:apply");
var IS_ACTIVE = /* @__PURE__ */ Symbol.for("astro:cache:active");
var AstroCache = class {
	#options = {};
	#tags = /* @__PURE__ */ new Set();
	#disabled = false;
	#provider;
	enabled = true;
	constructor(provider) {
		this.#provider = provider;
	}
	set(input) {
		if (input === false) {
			this.#disabled = true;
			this.#tags.clear();
			this.#options = {};
			return;
		}
		this.#disabled = false;
		let options;
		if (isLiveDataEntry(input)) {
			if (!input.cacheHint) return;
			options = input.cacheHint;
		} else options = input;
		if ("maxAge" in options && options.maxAge !== void 0) this.#options.maxAge = options.maxAge;
		if ("swr" in options && options.swr !== void 0) this.#options.swr = options.swr;
		if ("etag" in options && options.etag !== void 0) this.#options.etag = options.etag;
		if (options.lastModified !== void 0) {
			if (!this.#options.lastModified || options.lastModified > this.#options.lastModified) this.#options.lastModified = options.lastModified;
		}
		if (options.tags) for (const tag of options.tags) this.#tags.add(tag);
	}
	get tags() {
		return [...this.#tags];
	}
	/**
	* Get the current cache options (read-only snapshot).
	* Includes all accumulated options: maxAge, swr, tags, etag, lastModified.
	*/
	get options() {
		return {
			...this.#options,
			tags: this.tags
		};
	}
	async invalidate(input) {
		if (!this.#provider) throw new AstroError(CacheNotEnabled);
		let options;
		if (isLiveDataEntry(input)) options = { tags: input.cacheHint?.tags ?? [] };
		else options = input;
		return this.#provider.invalidate(options);
	}
	/** @internal */
	[APPLY_HEADERS](response, request) {
		if (this.#disabled) return;
		const finalOptions = {
			...this.#options,
			tags: this.tags
		};
		if (finalOptions.maxAge === void 0 && !finalOptions.tags?.length) return;
		const headers = this.#provider?.setHeaders?.(finalOptions, request) ?? defaultSetHeaders(finalOptions);
		for (const [key, value] of headers) response.headers.set(key, value);
	}
	/** @internal */
	get [IS_ACTIVE]() {
		return !this.#disabled && (this.#options.maxAge !== void 0 || this.#tags.size > 0);
	}
};
function applyCacheHeaders(cache, response, request) {
	if (APPLY_HEADERS in cache) cache[APPLY_HEADERS](response, request);
}
//#endregion
//#region node_modules/astro/dist/core/routing/parts.js
var ROUTE_DYNAMIC_SPLIT = /\[(.+?\(.+?\)|.+?)\]/;
var ROUTE_SPREAD = /^\.{3}.+$/;
function getParts(part, file) {
	const result = [];
	part.split(ROUTE_DYNAMIC_SPLIT).map((str, i) => {
		if (!str) return;
		const dynamic = i % 2 === 1;
		const [, content] = dynamic ? /([^(]+)$/.exec(str) || [null, null] : [null, str];
		if (!content || dynamic && !/^(?:\.\.\.)?[\w$]+$/.test(content)) throw new Error(`Invalid route ${file} \u2014 parameter name must match /^[a-zA-Z0-9_$]+$/`);
		result.push({
			content,
			dynamic,
			spread: dynamic && ROUTE_SPREAD.test(content)
		});
	});
	return result;
}
//#endregion
//#region node_modules/astro/dist/core/cache/runtime/route-matching.js
function compileCacheRoutes(routes, base, trailingSlash) {
	const compiled = Object.entries(routes).map(([path, options]) => {
		const segments = removeLeadingForwardSlash(path).split("/").filter(Boolean).map((s) => getParts(s, path));
		return {
			pattern: getPattern(segments, base, trailingSlash),
			options,
			segments,
			route: path
		};
	});
	compiled.sort((a, b) => routeComparator({
		segments: a.segments,
		route: a.route,
		type: "page"
	}, {
		segments: b.segments,
		route: b.route,
		type: "page"
	}));
	return compiled;
}
function matchCacheRoute(pathname, compiledRoutes) {
	for (const route of compiledRoutes) if (route.pattern.test(pathname)) return route.options;
	return null;
}
//#endregion
//#region node_modules/astro/dist/core/cache/handler.js
var CACHE_KEY = "cache";
function provideCache(state) {
	const pipeline = state.pipeline;
	if (!pipeline.cacheConfig) {
		state.provide(CACHE_KEY, { create: () => new DisabledAstroCache(pipeline.logger) });
		return;
	}
	if (pipeline.runtimeMode === "development") {
		state.provide(CACHE_KEY, { create: () => new NoopAstroCache() });
		return;
	}
	return provideCacheAsync(state, pipeline);
}
async function provideCacheAsync(state, pipeline) {
	const cacheProvider = await pipeline.getCacheProvider();
	state.provide(CACHE_KEY, { create() {
		const cache = new AstroCache(cacheProvider);
		if (pipeline.cacheConfig?.routes) {
			if (!pipeline.compiledCacheRoutes) pipeline.compiledCacheRoutes = compileCacheRoutes(pipeline.cacheConfig.routes, pipeline.manifest.base, pipeline.manifest.trailingSlash);
			const matched = matchCacheRoute(state.pathname, pipeline.compiledCacheRoutes);
			if (matched) cache.set(matched);
		}
		return cache;
	} });
}
var CacheHandler = class {
	#app;
	constructor(app) {
		this.#app = app;
	}
	async handle(state, next) {
		this.#app.pipeline.usedFeatures |= PipelineFeatures.cache;
		if (!this.#app.pipeline.cacheProvider) return next();
		const cache = state.resolve(CACHE_KEY);
		const cacheProvider = await this.#app.pipeline.getCacheProvider();
		if (cacheProvider?.onRequest) {
			const response2 = await cacheProvider.onRequest({
				request: state.request,
				url: new URL(state.request.url),
				waitUntil: state.renderOptions.waitUntil
			}, async () => {
				const res = await next();
				applyCacheHeaders(cache, res, state.request);
				return res;
			});
			response2.headers.delete("CDN-Cache-Control");
			response2.headers.delete("Cache-Tag");
			return response2;
		}
		const response = await next();
		applyCacheHeaders(cache, response, state.request);
		return response;
	}
};
//#endregion
//#region node_modules/astro/dist/core/redirects/render.js
function isExternalURL(url) {
	return url.startsWith("http://") || url.startsWith("https://") || url.startsWith("//");
}
function redirectIsExternal(redirect) {
	if (typeof redirect === "string") return isExternalURL(redirect);
	else return isExternalURL(redirect.destination);
}
function computeRedirectStatus(method, redirect, redirectRoute) {
	return redirectRoute && typeof redirect === "object" ? redirect.status : method === "GET" ? 301 : 308;
}
function resolveRedirectTarget(params, redirect, redirectRoute, trailingSlash) {
	if (typeof redirectRoute !== "undefined") return getRouteGenerator(redirectRoute.segments, trailingSlash)(params) || redirectRoute?.pathname || "/";
	else if (typeof redirect === "string") if (redirectIsExternal(redirect)) return redirect;
	else {
		let target = redirect;
		for (const param of Object.keys(params)) {
			const paramValue = params[param];
			target = target.replace(`[${param}]`, paramValue).replace(`[...${param}]`, paramValue);
		}
		return target;
	}
	else if (typeof redirect === "undefined") return "/";
	return redirect.destination;
}
async function renderRedirect(state) {
	state.pipeline.usedFeatures |= PipelineFeatures.redirects;
	const { redirect, redirectRoute } = state.routeData;
	const status = computeRedirectStatus(state.request.method, redirect, redirectRoute);
	const headers = { location: encodeURI(resolveRedirectTarget(state.params, redirect, redirectRoute, state.pipeline.manifest.trailingSlash)) };
	if (redirect && redirectIsExternal(redirect)) if (typeof redirect === "string") return Response.redirect(redirect, status);
	else return Response.redirect(redirect.destination, status);
	return new Response(null, {
		status,
		headers
	});
}
//#endregion
//#region node_modules/destr/dist/index.mjs
var suspectProtoRx = /"(?:_|\\u0{2}5[Ff]){2}(?:p|\\u0{2}70)(?:r|\\u0{2}72)(?:o|\\u0{2}6[Ff])(?:t|\\u0{2}74)(?:o|\\u0{2}6[Ff])(?:_|\\u0{2}5[Ff]){2}"\s*:/;
var suspectConstructorRx = /"(?:c|\\u0063)(?:o|\\u006[Ff])(?:n|\\u006[Ee])(?:s|\\u0073)(?:t|\\u0074)(?:r|\\u0072)(?:u|\\u0075)(?:c|\\u0063)(?:t|\\u0074)(?:o|\\u006[Ff])(?:r|\\u0072)"\s*:/;
var JsonSigRx = /^\s*["[{]|^\s*-?\d{1,16}(\.\d{1,17})?([Ee][+-]?\d+)?\s*$/;
function jsonParseTransform(key, value) {
	if (key === "__proto__" || key === "constructor" && value && typeof value === "object" && "prototype" in value) {
		warnKeyDropped(key);
		return;
	}
	return value;
}
function warnKeyDropped(key) {
	console.warn(`[destr] Dropping "${key}" key to prevent prototype pollution.`);
}
function destr(value, options = {}) {
	if (typeof value !== "string") return value;
	if (value[0] === "\"" && value[value.length - 1] === "\"" && value.indexOf("\\") === -1) return value.slice(1, -1);
	const _value = value.trim();
	if (_value.length <= 9) switch (_value.toLowerCase()) {
		case "true": return true;
		case "false": return false;
		case "undefined": return;
		case "null": return null;
		case "nan": return NaN;
		case "infinity": return Number.POSITIVE_INFINITY;
		case "-infinity": return Number.NEGATIVE_INFINITY;
	}
	if (!JsonSigRx.test(value)) {
		if (options.strict) throw new SyntaxError("[destr] Invalid JSON");
		return value;
	}
	try {
		if (suspectProtoRx.test(value) || suspectConstructorRx.test(value)) {
			if (options.strict) throw new Error("[destr] Possible prototype pollution");
			return JSON.parse(value, jsonParseTransform);
		}
		return JSON.parse(value);
	} catch (error) {
		if (options.strict) throw error;
		return value;
	}
}
//#endregion
//#region node_modules/unstorage/dist/shared/unstorage.zVDD2mZo.mjs
function wrapToPromise(value) {
	if (!value || typeof value.then !== "function") return Promise.resolve(value);
	return value;
}
function asyncCall(function_, ...arguments_) {
	try {
		return wrapToPromise(function_(...arguments_));
	} catch (error) {
		return Promise.reject(error);
	}
}
function isPrimitive(value) {
	const type = typeof value;
	return value === null || type !== "object" && type !== "function";
}
function isPureObject(value) {
	const proto = Object.getPrototypeOf(value);
	return !proto || proto.isPrototypeOf(Object);
}
function stringify$1(value) {
	if (isPrimitive(value)) return String(value);
	if (isPureObject(value) || Array.isArray(value)) return JSON.stringify(value);
	if (typeof value.toJSON === "function") return stringify$1(value.toJSON());
	throw new Error("[unstorage] Cannot stringify value!");
}
var BASE64_PREFIX = "base64:";
function serializeRaw(value) {
	if (typeof value === "string") return value;
	return BASE64_PREFIX + base64Encode(value);
}
function deserializeRaw(value) {
	if (typeof value !== "string") return value;
	if (!value.startsWith(BASE64_PREFIX)) return value;
	return base64Decode(value.slice(7));
}
function base64Decode(input) {
	if (globalThis.Buffer) return Buffer.from(input, "base64");
	return Uint8Array.from(globalThis.atob(input), (c) => c.codePointAt(0));
}
function base64Encode(input) {
	if (globalThis.Buffer) return Buffer.from(input).toString("base64");
	return globalThis.btoa(String.fromCodePoint(...input));
}
function normalizeKey(key) {
	if (!key) return "";
	return key.split("?")[0]?.replace(/[/\\]/g, ":").replace(/:+/g, ":").replace(/^:|:$/g, "") || "";
}
function joinKeys(...keys) {
	return normalizeKey(keys.join(":"));
}
function normalizeBaseKey(base) {
	base = normalizeKey(base);
	return base ? base + ":" : "";
}
function filterKeyByDepth(key, depth) {
	if (depth === void 0) return true;
	let substrCount = 0;
	let index = key.indexOf(":");
	while (index > -1) {
		substrCount++;
		index = key.indexOf(":", index + 1);
	}
	return substrCount <= depth;
}
function filterKeyByBase(key, base) {
	if (base) return key.startsWith(base) && key[key.length - 1] !== "$";
	return key[key.length - 1] !== "$";
}
//#endregion
//#region node_modules/unstorage/dist/index.mjs
function defineDriver(factory) {
	return factory;
}
var DRIVER_NAME = "memory";
var memory = defineDriver(() => {
	const data = /* @__PURE__ */ new Map();
	return {
		name: DRIVER_NAME,
		getInstance: () => data,
		hasItem(key) {
			return data.has(key);
		},
		getItem(key) {
			return data.get(key) ?? null;
		},
		getItemRaw(key) {
			return data.get(key) ?? null;
		},
		setItem(key, value) {
			data.set(key, value);
		},
		setItemRaw(key, value) {
			data.set(key, value);
		},
		removeItem(key) {
			data.delete(key);
		},
		getKeys() {
			return [...data.keys()];
		},
		clear() {
			data.clear();
		},
		dispose() {
			data.clear();
		}
	};
});
function createStorage(options = {}) {
	const context = {
		mounts: { "": options.driver || memory() },
		mountpoints: [""],
		watching: false,
		watchListeners: [],
		unwatch: {}
	};
	const getMount = (key) => {
		for (const base of context.mountpoints) if (key.startsWith(base)) return {
			base,
			relativeKey: key.slice(base.length),
			driver: context.mounts[base]
		};
		return {
			base: "",
			relativeKey: key,
			driver: context.mounts[""]
		};
	};
	const getMounts = (base, includeParent) => {
		return context.mountpoints.filter((mountpoint) => mountpoint.startsWith(base) || includeParent && base.startsWith(mountpoint)).map((mountpoint) => ({
			relativeBase: base.length > mountpoint.length ? base.slice(mountpoint.length) : void 0,
			mountpoint,
			driver: context.mounts[mountpoint]
		}));
	};
	const onChange = (event, key) => {
		if (!context.watching) return;
		key = normalizeKey(key);
		for (const listener of context.watchListeners) listener(event, key);
	};
	const startWatch = async () => {
		if (context.watching) return;
		context.watching = true;
		for (const mountpoint in context.mounts) context.unwatch[mountpoint] = await watch(context.mounts[mountpoint], onChange, mountpoint);
	};
	const stopWatch = async () => {
		if (!context.watching) return;
		for (const mountpoint in context.unwatch) await context.unwatch[mountpoint]();
		context.unwatch = {};
		context.watching = false;
	};
	const runBatch = (items, commonOptions, cb) => {
		const batches = /* @__PURE__ */ new Map();
		const getBatch = (mount) => {
			let batch = batches.get(mount.base);
			if (!batch) {
				batch = {
					driver: mount.driver,
					base: mount.base,
					items: []
				};
				batches.set(mount.base, batch);
			}
			return batch;
		};
		for (const item of items) {
			const isStringItem = typeof item === "string";
			const key = normalizeKey(isStringItem ? item : item.key);
			const value = isStringItem ? void 0 : item.value;
			const options2 = isStringItem || !item.options ? commonOptions : {
				...commonOptions,
				...item.options
			};
			const mount = getMount(key);
			getBatch(mount).items.push({
				key,
				value,
				relativeKey: mount.relativeKey,
				options: options2
			});
		}
		return Promise.all([...batches.values()].map((batch) => cb(batch))).then((r) => r.flat());
	};
	const storage = {
		hasItem(key, opts = {}) {
			key = normalizeKey(key);
			const { relativeKey, driver } = getMount(key);
			return asyncCall(driver.hasItem, relativeKey, opts);
		},
		getItem(key, opts = {}) {
			key = normalizeKey(key);
			const { relativeKey, driver } = getMount(key);
			return asyncCall(driver.getItem, relativeKey, opts).then((value) => destr(value));
		},
		getItems(items, commonOptions = {}) {
			return runBatch(items, commonOptions, (batch) => {
				if (batch.driver.getItems) return asyncCall(batch.driver.getItems, batch.items.map((item) => ({
					key: item.relativeKey,
					options: item.options
				})), commonOptions).then((r) => r.map((item) => ({
					key: joinKeys(batch.base, item.key),
					value: destr(item.value)
				})));
				return Promise.all(batch.items.map((item) => {
					return asyncCall(batch.driver.getItem, item.relativeKey, item.options).then((value) => ({
						key: item.key,
						value: destr(value)
					}));
				}));
			});
		},
		getItemRaw(key, opts = {}) {
			key = normalizeKey(key);
			const { relativeKey, driver } = getMount(key);
			if (driver.getItemRaw) return asyncCall(driver.getItemRaw, relativeKey, opts);
			return asyncCall(driver.getItem, relativeKey, opts).then((value) => deserializeRaw(value));
		},
		async setItem(key, value, opts = {}) {
			if (value === void 0) return storage.removeItem(key);
			key = normalizeKey(key);
			const { relativeKey, driver } = getMount(key);
			if (!driver.setItem) return;
			await asyncCall(driver.setItem, relativeKey, stringify$1(value), opts);
			if (!driver.watch) onChange("update", key);
		},
		async setItems(items, commonOptions) {
			await runBatch(items, commonOptions, async (batch) => {
				if (batch.driver.setItems) return asyncCall(batch.driver.setItems, batch.items.map((item) => ({
					key: item.relativeKey,
					value: stringify$1(item.value),
					options: item.options
				})), commonOptions);
				if (!batch.driver.setItem) return;
				await Promise.all(batch.items.map((item) => {
					return asyncCall(batch.driver.setItem, item.relativeKey, stringify$1(item.value), item.options);
				}));
			});
		},
		async setItemRaw(key, value, opts = {}) {
			if (value === void 0) return storage.removeItem(key, opts);
			key = normalizeKey(key);
			const { relativeKey, driver } = getMount(key);
			if (driver.setItemRaw) await asyncCall(driver.setItemRaw, relativeKey, value, opts);
			else if (driver.setItem) await asyncCall(driver.setItem, relativeKey, serializeRaw(value), opts);
			else return;
			if (!driver.watch) onChange("update", key);
		},
		async removeItem(key, opts = {}) {
			if (typeof opts === "boolean") opts = { removeMeta: opts };
			key = normalizeKey(key);
			const { relativeKey, driver } = getMount(key);
			if (!driver.removeItem) return;
			await asyncCall(driver.removeItem, relativeKey, opts);
			if (opts.removeMeta || opts.removeMata) await asyncCall(driver.removeItem, relativeKey + "$", opts);
			if (!driver.watch) onChange("remove", key);
		},
		async getMeta(key, opts = {}) {
			if (typeof opts === "boolean") opts = { nativeOnly: opts };
			key = normalizeKey(key);
			const { relativeKey, driver } = getMount(key);
			const meta = /* @__PURE__ */ Object.create(null);
			if (driver.getMeta) Object.assign(meta, await asyncCall(driver.getMeta, relativeKey, opts));
			if (!opts.nativeOnly) {
				const value = await asyncCall(driver.getItem, relativeKey + "$", opts).then((value_) => destr(value_));
				if (value && typeof value === "object") {
					if (typeof value.atime === "string") value.atime = new Date(value.atime);
					if (typeof value.mtime === "string") value.mtime = new Date(value.mtime);
					Object.assign(meta, value);
				}
			}
			return meta;
		},
		setMeta(key, value, opts = {}) {
			return this.setItem(key + "$", value, opts);
		},
		removeMeta(key, opts = {}) {
			return this.removeItem(key + "$", opts);
		},
		async getKeys(base, opts = {}) {
			base = normalizeBaseKey(base);
			const mounts = getMounts(base, true);
			let maskedMounts = [];
			const allKeys = [];
			let allMountsSupportMaxDepth = true;
			for (const mount of mounts) {
				if (!mount.driver.flags?.maxDepth) allMountsSupportMaxDepth = false;
				const rawKeys = await asyncCall(mount.driver.getKeys, mount.relativeBase, opts);
				for (const key of rawKeys) {
					const fullKey = mount.mountpoint + normalizeKey(key);
					if (!maskedMounts.some((p) => fullKey.startsWith(p))) allKeys.push(fullKey);
				}
				maskedMounts = [mount.mountpoint, ...maskedMounts.filter((p) => !p.startsWith(mount.mountpoint))];
			}
			const shouldFilterByDepth = opts.maxDepth !== void 0 && !allMountsSupportMaxDepth;
			return allKeys.filter((key) => (!shouldFilterByDepth || filterKeyByDepth(key, opts.maxDepth)) && filterKeyByBase(key, base));
		},
		async clear(base, opts = {}) {
			base = normalizeBaseKey(base);
			await Promise.all(getMounts(base, false).map(async (m) => {
				if (m.driver.clear) return asyncCall(m.driver.clear, m.relativeBase, opts);
				if (m.driver.removeItem) {
					const keys = await m.driver.getKeys(m.relativeBase || "", opts);
					return Promise.all(keys.map((key) => m.driver.removeItem(key, opts)));
				}
			}));
		},
		async dispose() {
			await Promise.all(Object.values(context.mounts).map((driver) => dispose(driver)));
		},
		async watch(callback) {
			await startWatch();
			context.watchListeners.push(callback);
			return async () => {
				context.watchListeners = context.watchListeners.filter((listener) => listener !== callback);
				if (context.watchListeners.length === 0) await stopWatch();
			};
		},
		async unwatch() {
			context.watchListeners = [];
			await stopWatch();
		},
		mount(base, driver) {
			base = normalizeBaseKey(base);
			if (base && context.mounts[base]) throw new Error(`already mounted at ${base}`);
			if (base) {
				context.mountpoints.push(base);
				context.mountpoints.sort((a, b) => b.length - a.length);
			}
			context.mounts[base] = driver;
			if (context.watching) Promise.resolve(watch(driver, onChange, base)).then((unwatcher) => {
				context.unwatch[base] = unwatcher;
			}).catch(console.error);
			return storage;
		},
		async unmount(base, _dispose = true) {
			base = normalizeBaseKey(base);
			if (!base || !context.mounts[base]) return;
			if (context.watching && base in context.unwatch) {
				context.unwatch[base]?.();
				delete context.unwatch[base];
			}
			if (_dispose) await dispose(context.mounts[base]);
			context.mountpoints = context.mountpoints.filter((key) => key !== base);
			delete context.mounts[base];
		},
		getMount(key = "") {
			key = normalizeKey(key) + ":";
			const m = getMount(key);
			return {
				driver: m.driver,
				base: m.base
			};
		},
		getMounts(base = "", opts = {}) {
			base = normalizeKey(base);
			return getMounts(base, opts.parents).map((m) => ({
				driver: m.driver,
				base: m.mountpoint
			}));
		},
		keys: (base, opts = {}) => storage.getKeys(base, opts),
		get: (key, opts = {}) => storage.getItem(key, opts),
		set: (key, value, opts = {}) => storage.setItem(key, value, opts),
		has: (key, opts = {}) => storage.hasItem(key, opts),
		del: (key, opts = {}) => storage.removeItem(key, opts),
		remove: (key, opts = {}) => storage.removeItem(key, opts)
	};
	return storage;
}
function watch(driver, onChange, base) {
	return driver.watch ? driver.watch((event, key) => onChange(event, base + key)) : () => {};
}
async function dispose(driver) {
	if (typeof driver.dispose === "function") await asyncCall(driver.dispose);
}
//#endregion
//#region node_modules/astro/dist/core/session/runtime.js
var PERSIST_SYMBOL = /* @__PURE__ */ Symbol();
var DEFAULT_COOKIE_NAME = "astro-session";
var VALID_COOKIE_REGEX = /^[\w-]+$/;
var unflatten = (parsed, _) => {
	return unflatten$1(parsed, { URL: (href) => new URL(href) });
};
var stringify = (data, _) => {
	return stringify$2(data, { URL: (val) => val instanceof URL && val.href });
};
var AstroSession = class AstroSession {
	#cookies;
	#config;
	#cookieConfig;
	#cookieName;
	#storage;
	#data;
	#sessionID;
	#toDestroy = /* @__PURE__ */ new Set();
	#toDelete = /* @__PURE__ */ new Set();
	#dirty = false;
	#cookieSet = false;
	#sessionIDFromCookie = false;
	#partial = true;
	#driverFactory;
	static #sharedStorage = /* @__PURE__ */ new Map();
	constructor({ cookies, config, runtimeMode, driverFactory, mockStorage }) {
		if (!config) throw new AstroError({
			...SessionStorageInitError,
			message: SessionStorageInitError.message("No driver was defined in the session configuration and the adapter did not provide a default driver.")
		});
		this.#cookies = cookies;
		this.#driverFactory = driverFactory;
		const { cookie: cookieConfig = DEFAULT_COOKIE_NAME, ...configRest } = config;
		let cookieConfigObject;
		if (typeof cookieConfig === "object") {
			const { name = DEFAULT_COOKIE_NAME, ...rest } = cookieConfig;
			this.#cookieName = name;
			cookieConfigObject = rest;
		} else this.#cookieName = cookieConfig || DEFAULT_COOKIE_NAME;
		this.#cookieConfig = {
			sameSite: "lax",
			secure: runtimeMode === "production",
			path: "/",
			...cookieConfigObject,
			httpOnly: true
		};
		this.#config = configRest;
		if (mockStorage) this.#storage = mockStorage;
	}
	/**
	* Gets a session value. Returns `undefined` if the session or value does not exist.
	*/
	async get(key) {
		return (await this.#ensureData()).get(key)?.data;
	}
	/**
	* Checks if a session value exists.
	*/
	async has(key) {
		return (await this.#ensureData()).has(key);
	}
	/**
	* Gets all session values.
	*/
	async keys() {
		return (await this.#ensureData()).keys();
	}
	/**
	* Gets all session values.
	*/
	async values() {
		return [...(await this.#ensureData()).values()].map((entry) => entry.data);
	}
	/**
	* Gets all session entries.
	*/
	async entries() {
		return [...(await this.#ensureData()).entries()].map(([key, entry]) => [key, entry.data]);
	}
	/**
	* Deletes a session value.
	*/
	delete(key) {
		this.#data ??= /* @__PURE__ */ new Map();
		this.#data.delete(key);
		if (this.#partial) this.#toDelete.add(key);
		this.#dirty = true;
	}
	/**
	* Sets a session value. The session is created if it does not exist.
	*/
	set(key, value, { ttl } = {}) {
		if (!key) throw new AstroError({
			...SessionStorageSaveError,
			message: "The session key was not provided."
		});
		let cloned;
		try {
			cloned = unflatten(JSON.parse(stringify(value)));
		} catch (err) {
			throw new AstroError({
				...SessionStorageSaveError,
				message: `The session data for ${key} could not be serialized.`,
				hint: "See the devalue library for all supported types: https://github.com/rich-harris/devalue"
			}, { cause: err });
		}
		if (!this.#cookieSet) {
			this.#setCookie();
			this.#cookieSet = true;
		}
		this.#data ??= /* @__PURE__ */ new Map();
		const lifetime = ttl ?? this.#config.ttl;
		const expires = typeof lifetime === "number" ? Date.now() + lifetime * 1e3 : lifetime;
		this.#data.set(key, {
			data: cloned,
			expires
		});
		this.#dirty = true;
	}
	/**
	* Destroys the session, clearing the cookie and storage if it exists.
	*/
	destroy() {
		const sessionId = this.#sessionID ?? this.#cookies.get(this.#cookieName)?.value;
		if (sessionId) this.#toDestroy.add(sessionId);
		this.#cookies.delete(this.#cookieName, this.#cookieConfig);
		this.#sessionID = void 0;
		this.#data = void 0;
		this.#dirty = true;
	}
	/**
	* Regenerates the session, creating a new session ID. The existing session data is preserved.
	*/
	async regenerate() {
		let data = /* @__PURE__ */ new Map();
		try {
			data = await this.#ensureData();
		} catch (err) {
			console.error("Failed to load session data during regeneration:", err);
		}
		const oldSessionId = this.#sessionID;
		this.#sessionID = crypto.randomUUID();
		this.#sessionIDFromCookie = false;
		this.#data = data;
		this.#dirty = true;
		await this.#setCookie();
		if (oldSessionId && this.#storage) this.#storage.removeItem(oldSessionId).catch((err) => {
			console.error("Failed to remove old session data:", err);
		});
	}
	async [PERSIST_SYMBOL]() {
		if (!this.#dirty && !this.#toDestroy.size) return;
		const storage = await this.#ensureStorage();
		if (this.#dirty && this.#data) {
			const data = await this.#ensureData();
			this.#toDelete.forEach((key2) => data.delete(key2));
			const key = this.#ensureSessionID();
			let serialized;
			try {
				serialized = stringify(data);
			} catch (err) {
				throw new AstroError({
					...SessionStorageSaveError,
					message: SessionStorageSaveError.message("The session data could not be serialized.", this.#config.driver)
				}, { cause: err });
			}
			await storage.setItem(key, serialized);
			this.#dirty = false;
		}
		if (this.#toDestroy.size > 0) {
			const cleanupPromises = [...this.#toDestroy].map((sessionId) => storage.removeItem(sessionId).catch((err) => {
				console.error("Failed to clean up session %s:", sessionId, err);
			}));
			await Promise.all(cleanupPromises);
			this.#toDestroy.clear();
		}
	}
	get sessionID() {
		return this.#sessionID;
	}
	/**
	* Loads a session from storage with the given ID, and replaces the current session.
	* Any changes made to the current session will be lost.
	* This is not normally needed, as the session is automatically loaded using the cookie.
	* However it can be used to restore a session where the ID has been recorded somewhere
	* else (e.g. in a database).
	*/
	async load(sessionID) {
		this.#sessionID = sessionID;
		this.#data = void 0;
		await this.#setCookie();
		await this.#ensureData();
	}
	/**
	* Sets the session cookie.
	*/
	async #setCookie() {
		if (!VALID_COOKIE_REGEX.test(this.#cookieName)) throw new AstroError({
			...SessionStorageSaveError,
			message: "Invalid cookie name. Cookie names can only contain letters, numbers, and dashes."
		});
		const value = this.#ensureSessionID();
		this.#cookies.set(this.#cookieName, value, this.#cookieConfig);
	}
	/**
	* Attempts to load the session data from storage, or creates a new data object if none exists.
	* If there is existing partial data, it will be merged into the new data object.
	*/
	async #ensureData() {
		if (this.#data && !this.#partial) return this.#data;
		this.#data ??= /* @__PURE__ */ new Map();
		if (!this.#sessionID && !this.#cookies.get(this.#cookieName)?.value) {
			this.#partial = false;
			return this.#data;
		}
		const raw = await (await this.#ensureStorage()).get(this.#ensureSessionID());
		if (!raw) {
			if (this.#sessionIDFromCookie) {
				this.#sessionID = crypto.randomUUID();
				this.#sessionIDFromCookie = false;
				if (this.#cookieSet) await this.#setCookie();
			}
			return this.#data;
		}
		try {
			const storedMap = unflatten(raw);
			if (!(storedMap instanceof Map)) {
				await this.destroy();
				throw new AstroError({
					...SessionStorageInitError,
					message: SessionStorageInitError.message("The session data was an invalid type.", this.#config.driver)
				});
			}
			const now = Date.now();
			for (const [key, value] of storedMap) {
				const expired = typeof value.expires === "number" && value.expires < now;
				if (!this.#data.has(key) && !this.#toDelete.has(key) && !expired) this.#data.set(key, value);
			}
			this.#partial = false;
			return this.#data;
		} catch (err) {
			await this.destroy();
			if (err instanceof AstroError) throw err;
			throw new AstroError({
				...SessionStorageInitError,
				message: SessionStorageInitError.message("The session data could not be parsed.", this.#config.driver)
			}, { cause: err });
		}
	}
	/**
	* Returns the session ID, generating a new one if it does not exist.
	*/
	#ensureSessionID() {
		if (!this.#sessionID) {
			const cookieValue = this.#cookies.get(this.#cookieName)?.value;
			if (cookieValue) {
				this.#sessionID = cookieValue;
				this.#sessionIDFromCookie = true;
			} else this.#sessionID = crypto.randomUUID();
		}
		return this.#sessionID;
	}
	/**
	* Ensures the storage is initialized.
	* This is called automatically when a storage operation is needed.
	*/
	async #ensureStorage() {
		if (this.#storage) return this.#storage;
		if (AstroSession.#sharedStorage.has(this.#config.driver)) {
			this.#storage = AstroSession.#sharedStorage.get(this.#config.driver);
			return this.#storage;
		}
		if (!this.#driverFactory) throw new AstroError({
			...SessionStorageInitError,
			message: SessionStorageInitError.message("Astro could not load the driver correctly. Does it exist?", this.#config.driver)
		});
		const driver = this.#driverFactory;
		try {
			this.#storage = createStorage({ driver: {
				...driver(this.#config.options),
				hasItem() {
					return false;
				},
				getKeys() {
					return [];
				}
			} });
			AstroSession.#sharedStorage.set(this.#config.driver, this.#storage);
			return this.#storage;
		} catch (err) {
			throw new AstroError({
				...SessionStorageInitError,
				message: SessionStorageInitError.message("Unknown error", this.#config.driver)
			}, { cause: err });
		}
	}
};
//#endregion
//#region node_modules/astro/dist/core/session/handler.js
var SESSION_KEY = "session";
function provideSession(state) {
	state.pipeline.usedFeatures |= PipelineFeatures.sessions;
	const config = state.pipeline.manifest.sessionConfig;
	if (!config) return;
	return provideSessionAsync(state, config);
}
async function provideSessionAsync(state, config) {
	const pipeline = state.pipeline;
	const driverFactory = await pipeline.getSessionDriver();
	if (!driverFactory) return;
	state.provide(SESSION_KEY, {
		create() {
			const cookies = state.cookies;
			return new AstroSession({
				cookies,
				config,
				runtimeMode: pipeline.runtimeMode,
				driverFactory,
				mockStorage: null
			});
		},
		finalize(session) {
			return session[PERSIST_SYMBOL]();
		}
	});
}
//#endregion
//#region node_modules/astro/dist/core/routing/handler.js
var AstroHandler = class {
	#app;
	#trailingSlashHandler;
	#actionHandler;
	#astroMiddleware;
	#pagesHandler;
	#cacheHandler;
	/** Bound callback for the middleware chain — created once, reused per request. */
	#renderRouteCallback;
	/**
	* i18n post-processor. Only set when the app has i18n configured and
	* the strategy is not `manual` — for the manual strategy users wire
	* `astro:i18n.middleware(...)` into their own `onRequest`.
	*/
	#i18n;
	/** Whether sessions are configured on the manifest. */
	#hasSession;
	constructor(app) {
		this.#app = app;
		this.#trailingSlashHandler = new TrailingSlashHandler(app);
		this.#actionHandler = new ActionHandler();
		this.#astroMiddleware = new AstroMiddleware(app.pipeline);
		this.#pagesHandler = new PagesHandler(app.pipeline);
		this.#cacheHandler = new CacheHandler(app);
		this.#renderRouteCallback = this.#actionsAndPages.bind(this);
		this.#hasSession = !!app.manifest.sessionConfig;
		const i18n = app.manifest.i18n;
		if (i18n && i18n.strategy !== "manual") this.#i18n = new I18n(i18n, app.manifest.base, app.manifest.trailingSlash, app.manifest.buildFormat);
	}
	/**
	* Runs actions then pages — the callback at the bottom of the
	* middleware chain. Bound once in the constructor to avoid
	* per-request closure allocation.
	*/
	#actionsAndPages(state, ctx) {
		if (!state.skipMiddleware) {
			const actionResult = this.#actionHandler.handle(ctx, state);
			if (actionResult) return actionResult.then((response) => response ?? this.#pagesHandler.handle(state, ctx));
		}
		return this.#pagesHandler.handle(state, ctx);
	}
	async handle(state) {
		state.pipeline.usedFeatures |= ALL_PIPELINE_FEATURES;
		if (state.invalidEncoding) return new Response(null, {
			status: 400,
			statusText: "Bad Request"
		});
		const trailingSlashRedirect = this.#trailingSlashHandler.handle(state);
		if (trailingSlashRedirect) return trailingSlashRedirect;
		if (!state.routeData) return this.#app.renderError(state.request, {
			...state.renderOptions,
			status: 404,
			pathname: state.pathname
		});
		return this.render(state);
	}
	/**
	* Renders a response for the given `FetchState`. Assumes
	* trailing-slash redirects and routeData resolution have already run.
	*
	* User-triggered rewrites (`Astro.rewrite` / `ctx.rewrite`) go through
	* `Rewrites.execute` on the current `FetchState` — they mutate the
	* existing state in place and re-run middleware + page dispatch.
	*/
	async render(state) {
		const routeData = state.routeData;
		const pathname = state.pathname;
		const request = state.request;
		const { addCookieHeader } = state.renderOptions;
		state.status = this.#app.getDefaultStatusCode(routeData, pathname);
		let response;
		try {
			const sessionP = this.#hasSession ? provideSession(state) : void 0;
			const cacheP = provideCache(state);
			if (sessionP || cacheP) await Promise.all([sessionP, cacheP]);
			state.pipeline.usedFeatures |= PipelineFeatures.sessions;
			if (routeData.type === "redirect") {
				const redirectResponse = await renderRedirect(state);
				this.#app.logThisRequest({
					pathname,
					method: request.method,
					statusCode: redirectResponse.status,
					isRewrite: false,
					timeStart: state.timeStart
				});
				prepareResponse(redirectResponse, { addCookieHeader });
				this.#app.pipeline.logger.flush();
				return redirectResponse;
			}
			if (!this.#app.pipeline.cacheProvider) {
				this.#app.pipeline.usedFeatures |= PipelineFeatures.cache;
				response = await this.#astroMiddleware.handle(state, this.#renderRouteCallback);
				if (this.#i18n) response = await this.#i18n.finalize(state, response);
			} else {
				const runPipeline = async () => {
					let res = await this.#astroMiddleware.handle(state, this.#renderRouteCallback);
					if (this.#i18n) res = await this.#i18n.finalize(state, res);
					return res;
				};
				response = await this.#cacheHandler.handle(state, runPipeline);
			}
			this.#app.logThisRequest({
				pathname,
				method: request.method,
				statusCode: response.status,
				isRewrite: state.isRewriting,
				timeStart: state.timeStart
			});
		} catch (err) {
			this.#app.logger.error(null, err.stack || err.message || String(err));
			return this.#app.renderError(request, {
				...state.renderOptions,
				status: 500,
				error: err,
				pathname: state.pathname
			});
		} finally {
			const finalize = state.finalizeAll();
			if (finalize) await finalize;
		}
		if (REROUTABLE_STATUS_CODES.includes(response.status) && response.body === null && !state.skipErrorReroute) return this.#app.renderError(request, {
			...state.renderOptions,
			response,
			status: response.status,
			error: response.status === 500 ? null : void 0,
			pathname: state.pathname
		});
		prepareResponse(response, { addCookieHeader });
		this.#app.pipeline.logger.flush();
		return response;
	}
};
//#endregion
//#region node_modules/astro/dist/core/fetch/default-handler.js
var DefaultFetchHandler = class {
	#app;
	#handler;
	constructor(app) {
		this.#app = app ?? null;
		this.#handler = app ? new AstroHandler(app) : null;
	}
	/**
	* Fast path: called directly by `BaseApp.render()` with pre-resolved
	* options, avoiding the `Reflect.set/get` round-trip through the request.
	*/
	renderWithOptions(request, options) {
		if (!this.#app) {
			const app = Reflect.get(request, appSymbol);
			if (!app) throw new Error("No fetch handler provided.");
			this.#app = app;
			this.#handler = new AstroHandler(app);
		}
		const state = new FetchState(this.#app.pipeline, request, options);
		return this.#handler.handle(state);
	}
	fetch = (request) => {
		if (!this.#app) {
			const app = Reflect.get(request, appSymbol);
			if (!app) throw new Error("No fetch handler provided.");
			this.#app = app;
			this.#handler = new AstroHandler(app);
		}
		const state = new FetchState(this.#app.pipeline, request);
		if (!this.#handler) throw new Error("No fetch handler provided.");
		return this.#handler.handle(state);
	};
};
//#endregion
//#region \0virtual:astro:fetchable
var _virtual_astro_fetchable_default = new DefaultFetchHandler();
//#endregion
//#region node_modules/astro/dist/i18n/error-routes.js
function isLocalizedErrorRoute(route, status, locales) {
	if (!locales) return false;
	const suffix = `/${status}`;
	if (!route.endsWith(suffix)) return false;
	const localeSegment = route.slice(0, -suffix.length);
	if (!localeSegment || localeSegment.includes("/", 1)) return false;
	return pathHasLocale(localeSegment, locales);
}
function getErrorRoutePath(pathname, status, routes, locales, appendTrailingSlash = false) {
	const suffix = appendTrailingSlash ? "/" : "";
	if (locales) {
		const firstSegment = pathname.split("/").find(Boolean);
		if (firstSegment && pathHasLocale(`/${firstSegment}`, locales)) {
			const localized = `/${firstSegment}/${status}`;
			if (routes.some((route) => route.route === localized)) return `${localized}${suffix}`;
		}
	}
	return `/${status}${suffix}`;
}
//#endregion
//#region node_modules/astro/dist/core/output-filename.js
var STATUS_CODE_PAGES = /* @__PURE__ */ new Set(["/404", "/500"]);
function getOutputFilename(buildFormat, name, routeData) {
	if (routeData.type === "endpoint") return name;
	if (name === "/" || name === "") return name === "" ? "index.html" : "/index.html";
	if (buildFormat === "file" || STATUS_CODE_PAGES.has(name)) return `${removeTrailingForwardSlash(name || "index")}.html`;
	if (buildFormat === "preserve" && !routeData.isIndex) return `${removeTrailingForwardSlash(name || "index")}.html`;
	return `${removeTrailingForwardSlash(name)}/index.html`;
}
//#endregion
//#region node_modules/astro/dist/core/errors/default-handler.js
var DefaultErrorHandler = class {
	#app;
	#astroMiddleware;
	#pagesHandler;
	constructor(app) {
		this.#app = app;
		this.#astroMiddleware = new AstroMiddleware(app.pipeline);
		this.#pagesHandler = new PagesHandler(app.pipeline);
	}
	async renderError(request, { status, response: originalResponse, skipMiddleware = false, error, pathname, ...resolvedRenderOptions }) {
		const app = this.#app;
		const resolvedPathname = pathname ?? new FetchState(app.pipeline, request).pathname;
		const errorRouteData = matchRoute(getErrorRoutePath(resolvedPathname, status, app.manifestData.routes, app.manifest.i18n?.locales, app.manifest.trailingSlash === "always"), app.manifestData);
		const url = new URL(request.url);
		if (errorRouteData) {
			if (errorRouteData.prerender) {
				const allowedDomains = app.manifest.allowedDomains;
				const safeOrigin = validateHost(url.host, url.protocol.replace(":", ""), allowedDomains) ? url.origin : `${url.protocol}//localhost`;
				const statusURL = new URL(`${app.baseWithoutTrailingSlash}${getOutputFilename(app.manifest.buildFormat, errorRouteData.route, errorRouteData)}`, safeOrigin);
				if (statusURL.toString() !== request.url && resolvedRenderOptions.prerenderedErrorPageFetch) try {
					const newResponse = mergeResponses(await resolvedRenderOptions.prerenderedErrorPageFetch(statusURL.toString()), originalResponse, {
						status,
						removeContentEncodingHeaders: true
					});
					prepareResponse(newResponse, resolvedRenderOptions);
					return newResponse;
				} catch {
					const response2 = mergeResponses(new Response(null, { status }), originalResponse);
					prepareResponse(response2, resolvedRenderOptions);
					return response2;
				}
			}
			const mod = await app.pipeline.getComponentByRoute(errorRouteData);
			const errorState = new FetchState(app.pipeline, request);
			errorState.skipMiddleware = skipMiddleware;
			errorState.clientAddress = resolvedRenderOptions.clientAddress;
			errorState.routeData = errorRouteData;
			errorState.pathname = resolvedPathname;
			errorState.status = status;
			errorState.componentInstance = mod;
			errorState.locals = resolvedRenderOptions.locals ?? {};
			errorState.initialProps = { error };
			try {
				await provideSession(errorState);
				const newResponse = mergeResponses(await this.#astroMiddleware.handle(errorState, this.#pagesHandler.handle.bind(this.#pagesHandler)), originalResponse);
				prepareResponse(newResponse, resolvedRenderOptions);
				return newResponse;
			} catch {
				if (skipMiddleware === false) return this.renderError(request, {
					...resolvedRenderOptions,
					status,
					error,
					response: originalResponse,
					skipMiddleware: true,
					pathname: resolvedPathname
				});
			} finally {
				await errorState.finalizeAll();
			}
		}
		const response = mergeResponses(new Response(null, { status }), originalResponse);
		prepareResponse(response, resolvedRenderOptions);
		return response;
	}
};
function mergeResponses(newResponse, originalResponse, override) {
	let newResponseHeaders = newResponse.headers;
	if (override?.removeContentEncodingHeaders) {
		newResponseHeaders = new Headers(newResponseHeaders);
		newResponseHeaders.delete("Content-Encoding");
		newResponseHeaders.delete("Content-Length");
	}
	if (!originalResponse) {
		if (override !== void 0) return new Response(newResponse.body, {
			status: override.status,
			statusText: newResponse.statusText,
			headers: newResponseHeaders
		});
		return newResponse;
	}
	const status = override?.status ? override.status : originalResponse.status === 200 ? newResponse.status : originalResponse.status;
	try {
		originalResponse.headers.delete("Content-type");
		originalResponse.headers.delete("Content-Length");
		originalResponse.headers.delete("Transfer-Encoding");
	} catch {}
	const newHeaders = new Headers();
	const seen = /* @__PURE__ */ new Set();
	for (const [name, value] of originalResponse.headers) {
		newHeaders.append(name, value);
		seen.add(name.toLowerCase());
	}
	for (const [name, value] of newResponseHeaders) if (!seen.has(name.toLowerCase())) newHeaders.append(name, value);
	const mergedResponse = new Response(newResponse.body, {
		status,
		statusText: status === 200 ? newResponse.statusText : originalResponse.statusText,
		headers: newHeaders
	});
	const originalCookies = getCookiesFromResponse(originalResponse);
	const newCookies = getCookiesFromResponse(newResponse);
	if (originalCookies) {
		if (newCookies) for (const cookieValue of newCookies.consume()) originalResponse.headers.append("set-cookie", cookieValue);
		attachCookiesToResponse(mergedResponse, originalCookies);
	} else if (newCookies) attachCookiesToResponse(mergedResponse, newCookies);
	return mergedResponse;
}
//#endregion
//#region node_modules/astro/dist/core/app/base.js
var BaseApp = class BaseApp {
	manifest;
	manifestData;
	pipeline;
	#adapterLogger;
	baseWithoutTrailingSlash;
	/**
	* The handler that turns incoming `Request` objects into `Response`s.
	* Defaults to a `DefaultFetchHandler` pinned to this app and can be
	* overridden via `setFetchHandler` — typically by the bundled
	* entrypoint after importing `virtual:astro:fetchable`.
	*/
	#fetchHandler;
	#errorHandler;
	/**
	* Whether a custom fetch handler (from `src/fetch.ts`) has been set
	* via `setFetchHandler`. When false, the `DefaultFetchHandler` is
	* in use and all features are implicitly active.
	*/
	#hasCustomFetchHandler = false;
	/**
	* Whether the missing-feature check has already run. We only want
	* to warn once — after the first request in dev, or at build end.
	*/
	#featureCheckDone = false;
	get logger() {
		return this.pipeline.logger;
	}
	get adapterLogger() {
		const currentOptions = this.logger.options;
		if (!this.#adapterLogger || this.#adapterLogger.options !== currentOptions) this.#adapterLogger = new AstroIntegrationLogger(currentOptions, this.manifest.adapterName);
		return this.#adapterLogger;
	}
	constructor(manifest, streaming = true, ...args) {
		this.manifest = manifest;
		this.baseWithoutTrailingSlash = removeTrailingForwardSlash(manifest.base);
		this.pipeline = this.createPipeline(streaming, manifest, ...args);
		this.manifestData = this.pipeline.manifestData;
		this.#fetchHandler = new DefaultFetchHandler(this);
		this.#errorHandler = this.createErrorHandler();
	}
	/**
	* Override the fetch handler used to dispatch requests. Entrypoints
	* call this with the default export of `virtual:astro:fetchable` to
	* plug in a user-authored handler from `src/fetch.ts`.
	*/
	setFetchHandler(handler) {
		this.#fetchHandler = handler;
		this.#hasCustomFetchHandler = !(handler instanceof DefaultFetchHandler);
	}
	/**
	* Returns the error handler strategy used by this app. Override to
	* provide environment-specific behavior (dev overlay, build-time throws, etc.).
	*/
	createErrorHandler() {
		return new DefaultErrorHandler(this);
	}
	/**
	* Resets the cached adapter logger so it picks up a new logger instance.
	* Used by BuildApp when the logger is replaced via setOptions().
	*/
	resetAdapterLogger() {
		this.#adapterLogger = void 0;
	}
	getAllowedDomains() {
		return this.manifest.allowedDomains;
	}
	matchesAllowedDomains(forwardedHost, protocol) {
		return BaseApp.validateForwardedHost(forwardedHost, this.manifest.allowedDomains, protocol);
	}
	static validateForwardedHost(forwardedHost, allowedDomains, protocol) {
		if (!allowedDomains || allowedDomains.length === 0) return false;
		try {
			const testUrl = new URL(`${protocol || "https"}://${forwardedHost}`);
			return allowedDomains.some((pattern) => {
				return matchPattern(testUrl, pattern);
			});
		} catch {
			return false;
		}
	}
	set setManifestData(newManifestData) {
		this.manifestData = newManifestData;
		this.pipeline.manifestData = newManifestData;
		this.pipeline.rebuildRouter();
	}
	removeBase(pathname) {
		pathname = collapseDuplicateLeadingSlashes(pathname);
		if (pathname.startsWith(this.manifest.base)) return pathname.slice(this.baseWithoutTrailingSlash.length + 1);
		return pathname;
	}
	/**
	* Decodes a pathname with `decodeURI`, falling back to the raw pathname when it
	* contains an invalid percent-sequence (e.g. `%C0%AF`, an overlong-UTF-8 encoding of
	* `/` commonly sent by path-traversal scanners). A raw `decodeURI()` would throw
	* `URIError: URI malformed`, and because `match()` runs before `render()` that error
	* escapes the adapter's request handler as an uncaught exception (HTTP 500) that user
	* middleware can't catch.
	*/
	safeDecodeURI(pathname) {
		try {
			return decodeURI(pathname);
		} catch (e) {
			this.adapterLogger.debug(e.toString());
			return pathname;
		}
	}
	/**
	* Extracts the base-stripped, decoded pathname from a request.
	* Used by adapters to compute the pathname for dev-mode route matching.
	*/
	getPathnameFromRequest(request) {
		const url = new URL(request.url);
		const pathname = prependForwardSlash(this.removeBase(url.pathname));
		return this.safeDecodeURI(pathname);
	}
	/**
	* Given a `Request`, it returns the `RouteData` that matches its `pathname`. By default, prerendered
	* routes aren't returned, even if they are matched.
	*
	* When `allowPrerenderedRoutes` is `true`, the function returns matched prerendered routes too.
	* @param request
	* @param allowPrerenderedRoutes
	*/
	match(request, allowPrerenderedRoutes = false) {
		const url = new URL(request.url);
		if (this.manifest.assets.has(url.pathname)) return void 0;
		let pathname = this.computePathnameFromDomain(request);
		if (!pathname) pathname = prependForwardSlash(this.removeBase(url.pathname));
		const routeData = this.pipeline.matchRoute(this.safeDecodeURI(pathname));
		if (!routeData) return void 0;
		if (allowPrerenderedRoutes) return routeData;
		if (routeData.prerender) {
			if (routeData.params.length > 0) return this.pipeline.matchAllRoutes(this.safeDecodeURI(pathname)).find((r) => !r.prerender);
			return;
		}
		return routeData;
	}
	/**
	* A matching route function to use in the development server.
	* Contrary to the `.match` function, this function resolves props and params, returning the correct
	* route based on the priority, segments. It also returns the correct, resolved pathname.
	* @param pathname
	*/
	devMatch(pathname) {}
	computePathnameFromDomain(request) {
		return computePathnameFromDomain(request, new URL(request.url), this.manifest.i18n, this.manifest.base, this.manifest.trailingSlash, this.logger);
	}
	async render(request, { addCookieHeader = false, clientAddress = Reflect.get(request, clientAddressSymbol), locals, prerenderedErrorPageFetch = fetch, routeData, waitUntil } = {}) {
		await this.pipeline.getLogger();
		if (routeData) {
			this.logger.debug("router", "The adapter " + this.manifest.adapterName + " provided a custom RouteData for ", request.url);
			this.logger.debug("router", "RouteData");
			this.logger.debug("router", routeData);
		}
		if (locals) {
			if (typeof locals !== "object") {
				const error = new AstroError(LocalsNotAnObject);
				this.logger.error(null, error.stack);
				return this.renderError(request, {
					addCookieHeader,
					clientAddress,
					prerenderedErrorPageFetch,
					locals: void 0,
					routeData,
					waitUntil,
					status: 500,
					error
				});
			}
		}
		if (!routeData) {
			const domainPathname = this.computePathnameFromDomain(request);
			if (domainPathname) routeData = this.pipeline.matchRoute(this.safeDecodeURI(domainPathname));
		}
		const resolvedOptions = {
			addCookieHeader,
			clientAddress,
			prerenderedErrorPageFetch,
			locals,
			routeData,
			waitUntil
		};
		let response;
		if (this.#fetchHandler instanceof DefaultFetchHandler) {
			Reflect.set(request, appSymbol, this);
			response = await this.#fetchHandler.renderWithOptions(request, resolvedOptions);
		} else {
			setRenderOptions(request, resolvedOptions);
			Reflect.set(request, appSymbol, this);
			response = await this.#fetchHandler.fetch(request);
		}
		this.#warnMissingFeatures();
		if (response.headers.get("X-Astro-Error")) {
			response.headers.delete(ASTRO_ERROR_HEADER);
			return this.renderError(request, {
				addCookieHeader,
				clientAddress,
				prerenderedErrorPageFetch,
				locals,
				routeData,
				waitUntil,
				response,
				status: response.status,
				error: response.status === 500 ? null : void 0
			});
		}
		return response;
	}
	setCookieHeaders(response) {
		return getSetCookiesFromResponse(response);
	}
	/**
	* Reads all the cookies written by `Astro.cookie.set()` onto the passed response.
	* For example,
	* ```ts
	* for (const cookie_ of App.getSetCookieFromResponse(response)) {
	*     const cookie: string = cookie_
	* }
	* ```
	* @param response The response to read cookies from.
	* @returns An iterator that yields key-value pairs as equal-sign-separated strings.
	*/
	static getSetCookieFromResponse = getSetCookiesFromResponse;
	/**
	* If it is a known error code, try sending the according page (e.g. 404.astro / 500.astro).
	* This also handles pre-rendered /404 or /500 routes.
	*
	* Delegates to the app's configured `ErrorHandler`. To customize behavior
	* for a specific environment, override `createErrorHandler()` rather than
	* this method.
	*/
	async renderError(request, options) {
		return this.#errorHandler.renderError(request, options);
	}
	/**
	* One-shot check: after the first request with a custom `src/fetch.ts`,
	* compare `usedFeatures` against the manifest and warn about any
	* configured features the user's pipeline doesn't call.
	*/
	#warnMissingFeatures() {
		if (this.#featureCheckDone || !this.#hasCustomFetchHandler) return;
		this.#featureCheckDone = true;
		const manifest = this.manifest;
		const missing = [];
		const used = this.pipeline.usedFeatures;
		if (manifest.routes.some((r) => r.routeData.type === "redirect") && !(used & PipelineFeatures.redirects)) missing.push("redirects");
		if (manifest.sessionConfig && !(used & PipelineFeatures.sessions)) missing.push("sessions");
		if (manifest.actions && !(used & PipelineFeatures.actions)) missing.push("actions");
		if (manifest.middleware && !(used & PipelineFeatures.middleware)) missing.push("middleware");
		if (manifest.i18n && manifest.i18n.strategy !== "manual" && !(used & PipelineFeatures.i18n)) missing.push("i18n");
		if (manifest.cacheConfig && !(used & PipelineFeatures.cache)) missing.push("cache");
		for (const feature of missing) this.logger.warn("router", `Your project uses ${feature}, but your custom src/fetch.ts does not call the ${feature}() handler. This feature will not work unless you add it to your fetch.ts pipeline.`);
	}
	getDefaultStatusCode(routeData, pathname) {
		if (!routeData.pattern.test(pathname)) {
			for (const fallbackRoute of routeData.fallbackRoutes) if (fallbackRoute.pattern.test(pathname)) return 302;
		}
		const route = removeTrailingForwardSlash(routeData.route);
		const locales = this.manifest.i18n?.locales;
		if (isRoute404(route) || isLocalizedErrorRoute(route, 404, locales)) return 404;
		if (isRoute500(route) || isLocalizedErrorRoute(route, 500, locales)) return 500;
		return 200;
	}
	getManifest() {
		return this.pipeline.manifest;
	}
	logThisRequest({ pathname, method, statusCode, isRewrite, timeStart }) {
		const timeEnd = performance.now();
		this.logRequest({
			pathname,
			method,
			statusCode,
			isRewrite,
			reqTime: timeEnd - timeStart
		});
	}
};
//#endregion
//#region node_modules/astro/dist/assets/utils/getAssetsPrefix.js
function getAssetsPrefix(fileExtension, assetsPrefix) {
	let prefix = "";
	if (!assetsPrefix) prefix = "";
	else if (typeof assetsPrefix === "string") prefix = assetsPrefix;
	else prefix = assetsPrefix[fileExtension.slice(1)] || assetsPrefix.fallback;
	return prefix;
}
//#endregion
//#region node_modules/astro/dist/core/render/ssr-element.js
var URL_PARSE_BASE = "https://astro.build";
function splitAssetPath(path) {
	const parsed = new URL(path, URL_PARSE_BASE);
	return {
		pathname: !URL.canParse(path) && !path.startsWith("/") ? parsed.pathname.slice(1) : parsed.pathname,
		suffix: `${parsed.search}${parsed.hash}`
	};
}
function appendQueryParams(path, queryParams) {
	const queryString = queryParams.toString();
	if (!queryString) return path;
	const hashIndex = path.indexOf("#");
	const basePath = hashIndex === -1 ? path : path.slice(0, hashIndex);
	const hash = hashIndex === -1 ? "" : path.slice(hashIndex);
	return `${basePath}${basePath.includes("?") ? "&" : "?"}${queryString}${hash}`;
}
function createAssetLink(href, base, assetsPrefix, queryParams) {
	const { pathname, suffix } = splitAssetPath(href);
	let url = "";
	if (assetsPrefix) url = joinPaths(getAssetsPrefix(fileExtension(pathname), assetsPrefix), slash(pathname)) + suffix;
	else if (base) url = prependForwardSlash(joinPaths(base, slash(pathname))) + suffix;
	else url = href;
	if (queryParams) url = appendQueryParams(url, queryParams);
	return url;
}
function createStylesheetElement(stylesheet, base, assetsPrefix, queryParams) {
	if (stylesheet.type === "inline") return {
		props: {},
		children: stylesheet.content
	};
	else return {
		props: {
			rel: "stylesheet",
			href: createAssetLink(stylesheet.src, base, assetsPrefix, queryParams)
		},
		children: ""
	};
}
function createStylesheetElementSet(stylesheets, base, assetsPrefix, queryParams) {
	return new Set(stylesheets.map((s) => createStylesheetElement(s, base, assetsPrefix, queryParams)));
}
function createModuleScriptElement(script, base, assetsPrefix, queryParams) {
	if (script.type === "external") return createModuleScriptElementWithSrc(script.value, base, assetsPrefix, queryParams);
	else return {
		props: { type: "module" },
		children: script.value
	};
}
function createModuleScriptElementWithSrc(src, base, assetsPrefix, queryParams) {
	return {
		props: {
			type: "module",
			src: createAssetLink(src, base, assetsPrefix, queryParams)
		},
		children: ""
	};
}
//#endregion
//#region node_modules/astro/dist/core/app/pipeline.js
var AppPipeline = class AppPipeline extends Pipeline {
	getName() {
		return "AppPipeline";
	}
	static create({ manifest, streaming }) {
		const resolve = async function resolve2(specifier) {
			if (!(specifier in manifest.entryModules)) throw new Error(`Unable to resolve [${specifier}]`);
			const bundlePath = manifest.entryModules[specifier];
			if (bundlePath.startsWith("data:") || bundlePath.length === 0) return bundlePath;
			else return createAssetLink(bundlePath, manifest.base, manifest.assetsPrefix);
		};
		const logger = createConsoleLogger({ level: manifest.logLevel });
		return new AppPipeline(logger, manifest, "production", manifest.renderers, resolve, streaming, void 0, void 0, void 0, void 0, void 0, void 0, void 0, void 0);
	}
	async headElements(routeData) {
		const { assetsPrefix, base } = this.manifest;
		const routeInfo = this.manifest.routes.find((route) => route.routeData.route === routeData.route);
		const links = /* @__PURE__ */ new Set();
		const scripts = /* @__PURE__ */ new Set();
		const styles = createStylesheetElementSet(routeInfo?.styles ?? [], base, assetsPrefix);
		for (const script of routeInfo?.scripts ?? []) if ("stage" in script) {
			if (script.stage === "head-inline") scripts.add({
				props: {},
				children: script.children
			});
		} else scripts.add(createModuleScriptElement(script, base, assetsPrefix));
		return {
			links,
			styles,
			scripts
		};
	}
	componentMetadata() {}
	async getComponentByRoute(routeData) {
		return (await this.getModuleForRoute(routeData)).page();
	}
	async getModuleForRoute(route) {
		for (const defaultRoute of this.defaultRoutes) if (route.component === defaultRoute.component) return { page: () => Promise.resolve(defaultRoute.instance) };
		let routeToProcess = route;
		if (routeIsRedirect(route)) if (route.redirectRoute) routeToProcess = route.redirectRoute;
		else return RedirectSinglePageBuiltModule;
		else if (routeIsFallback(route)) routeToProcess = getFallbackRoute(route, this.manifest.routes);
		if (this.manifest.pageMap) {
			const importComponentInstance = this.manifest.pageMap.get(routeToProcess.component);
			if (!importComponentInstance) throw new Error(`Unexpectedly unable to find a component instance for route ${route.route}`);
			return await importComponentInstance();
		} else if (this.manifest.pageModule) return this.manifest.pageModule;
		throw new Error("Astro couldn't find the correct page to render, probably because it wasn't correctly mapped for SSR usage. This is an internal error, please file an issue.");
	}
	async tryRewrite(payload, request) {
		const { newUrl, pathname, routeData } = findRouteToRewrite({
			payload,
			request,
			routes: this.manifest?.routes.map((r) => r.routeData),
			trailingSlash: this.manifest.trailingSlash,
			buildFormat: this.manifest.buildFormat,
			base: this.manifest.base,
			outDir: this.manifest?.serverLike ? this.manifest.buildClientDir : this.manifest.outDir
		});
		return {
			newUrl,
			pathname,
			componentInstance: await this.getComponentByRoute(routeData),
			routeData
		};
	}
};
//#endregion
//#region node_modules/astro/dist/core/app/app.js
var App = class extends BaseApp {
	createPipeline(streaming) {
		return AppPipeline.create({
			manifest: this.manifest,
			streaming
		});
	}
	isDev() {
		return false;
	}
	logRequest(_options) {}
};
//#endregion
//#region node_modules/astro/dist/core/app/manifest.js
function deserializeManifest(serializedManifest, routesList) {
	const routes = [];
	if (serializedManifest.routes) for (const serializedRoute of serializedManifest.routes) {
		routes.push({
			...serializedRoute,
			routeData: deserializeRouteData(serializedRoute.routeData)
		});
		const route = serializedRoute;
		route.routeData = deserializeRouteData(serializedRoute.routeData);
	}
	if (routesList) for (const route of routesList?.routes) routes.push({
		file: "",
		links: [],
		scripts: [],
		styles: [],
		routeData: route
	});
	const assets = new Set(serializedManifest.assets);
	const componentMetadata = new Map(serializedManifest.componentMetadata);
	const inlinedScripts = new Map(serializedManifest.inlinedScripts);
	const clientDirectives = new Map(serializedManifest.clientDirectives);
	const key = decodeKey(serializedManifest.key);
	return {
		middleware() {
			return { onRequest: NOOP_MIDDLEWARE_FN };
		},
		...serializedManifest,
		rootDir: new URL(serializedManifest.rootDir),
		srcDir: new URL(serializedManifest.srcDir),
		publicDir: new URL(serializedManifest.publicDir),
		outDir: new URL(serializedManifest.outDir),
		cacheDir: new URL(serializedManifest.cacheDir),
		buildClientDir: new URL(serializedManifest.buildClientDir),
		buildServerDir: new URL(serializedManifest.buildServerDir),
		assets,
		componentMetadata,
		inlinedScripts,
		clientDirectives,
		routes,
		key
	};
}
function serializeRouteData(routeData, trailingSlash) {
	return {
		...routeData,
		pattern: routeData.pattern.source,
		redirectRoute: routeData.redirectRoute ? serializeRouteData(routeData.redirectRoute, trailingSlash) : void 0,
		fallbackRoutes: routeData.fallbackRoutes.map((fallbackRoute) => {
			return serializeRouteData(fallbackRoute, trailingSlash);
		}),
		_meta: { trailingSlash }
	};
}
function deserializeRouteData(rawRouteData) {
	return {
		route: rawRouteData.route,
		type: rawRouteData.type,
		pattern: new RegExp(rawRouteData.pattern),
		params: rawRouteData.params,
		component: rawRouteData.component,
		pathname: rawRouteData.pathname || void 0,
		segments: rawRouteData.segments,
		prerender: rawRouteData.prerender,
		redirect: rawRouteData.redirect,
		redirectRoute: rawRouteData.redirectRoute ? deserializeRouteData(rawRouteData.redirectRoute) : void 0,
		fallbackRoutes: rawRouteData.fallbackRoutes.map((fallback) => {
			return deserializeRouteData(fallback);
		}),
		isIndex: rawRouteData.isIndex,
		origin: rawRouteData.origin,
		distURL: rawRouteData.distURL
	};
}
function deserializeRouteInfo(rawRouteInfo) {
	return {
		styles: rawRouteInfo.styles,
		file: rawRouteInfo.file,
		links: rawRouteInfo.links,
		scripts: rawRouteInfo.scripts,
		routeData: deserializeRouteData(rawRouteInfo.routeData)
	};
}
//#endregion
//#region \0virtual:astro:renderers
var renderers = [];
[
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"type": "page",
			"component": "_server-islands.astro",
			"params": ["name"],
			"segments": [[{
				"content": "_server-islands",
				"dynamic": false,
				"spread": false
			}], [{
				"content": "name",
				"dynamic": true,
				"spread": false
			}]],
			"pattern": "^\\/_server-islands\\/([^/]+?)\\/$",
			"prerender": false,
			"isIndex": false,
			"fallbackRoutes": [],
			"route": "/_server-islands/[name]",
			"origin": "internal",
			"distURL": [],
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/_image",
			"component": "node_modules/@astrojs/cloudflare/dist/entrypoints/image-passthrough-endpoint.js",
			"params": [],
			"pathname": "/_image",
			"pattern": "^\\/_image\\/$",
			"segments": [[{
				"content": "_image",
				"dynamic": false,
				"spread": false
			}]],
			"type": "endpoint",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"isIndex": false,
			"origin": "internal",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/bom-cost-calculator-part2",
			"isIndex": false,
			"type": "page",
			"pattern": "^\\/bom-cost-calculator-part2\\/$",
			"segments": [[{
				"content": "bom-cost-calculator-part2",
				"dynamic": false,
				"spread": false
			}]],
			"params": [],
			"component": "src/pages/bom-cost-calculator-part2.astro",
			"pathname": "/bom-cost-calculator-part2",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/bom-cost-calculator-part3",
			"isIndex": false,
			"type": "page",
			"pattern": "^\\/bom-cost-calculator-part3\\/$",
			"segments": [[{
				"content": "bom-cost-calculator-part3",
				"dynamic": false,
				"spread": false
			}]],
			"params": [],
			"component": "src/pages/bom-cost-calculator-part3.astro",
			"pathname": "/bom-cost-calculator-part3",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/403",
			"isIndex": false,
			"type": "page",
			"pattern": "^\\/workspace\\/403\\/$",
			"segments": [[{
				"content": "workspace",
				"dynamic": false,
				"spread": false
			}], [{
				"content": "403",
				"dynamic": false,
				"spread": false
			}]],
			"params": [],
			"component": "src/pages/workspace/403.astro",
			"pathname": "/workspace/403",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/access-request",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/access-request\\/$",
			"segments": [[{
				"content": "workspace",
				"dynamic": false,
				"spread": false
			}], [{
				"content": "access-request",
				"dynamic": false,
				"spread": false
			}]],
			"params": [],
			"component": "src/pages/workspace/access-request.ts",
			"pathname": "/workspace/access-request",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/analytics",
			"isIndex": true,
			"type": "page",
			"pattern": "^\\/workspace\\/analytics\\/$",
			"segments": [[{
				"content": "workspace",
				"dynamic": false,
				"spread": false
			}], [{
				"content": "analytics",
				"dynamic": false,
				"spread": false
			}]],
			"params": [],
			"component": "src/pages/workspace/analytics/index.astro",
			"pathname": "/workspace/analytics",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/activity-approvals",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/activity-approvals\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "activity-approvals",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/activity-approvals.ts",
			"pathname": "/workspace/api/activity-approvals",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/activity-communications",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/activity-communications\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "activity-communications",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/activity-communications.ts",
			"pathname": "/workspace/api/activity-communications",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/activity-evidence",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/activity-evidence\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "activity-evidence",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/activity-evidence.ts",
			"pathname": "/workspace/api/activity-evidence",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/activity-formats",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/activity-formats\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "activity-formats",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/activity-formats.ts",
			"pathname": "/workspace/api/activity-formats",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/activity-planning",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/activity-planning\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "activity-planning",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/activity-planning.ts",
			"pathname": "/workspace/api/activity-planning",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/activity-workspace",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/activity-workspace\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "activity-workspace",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/activity-workspace.ts",
			"pathname": "/workspace/api/activity-workspace",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/analytics",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/analytics\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "analytics",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/analytics.ts",
			"pathname": "/workspace/api/analytics",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/calendars",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/calendars\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "calendars",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/calendars.ts",
			"pathname": "/workspace/api/calendars",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/costing",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/costing\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "costing",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/costing.ts",
			"pathname": "/workspace/api/costing",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/customer-intelligence",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/customer-intelligence\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "customer-intelligence",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/customer-intelligence.ts",
			"pathname": "/workspace/api/customer-intelligence",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/customer-search",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/customer-search\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "customer-search",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/customer-search.ts",
			"pathname": "/workspace/api/customer-search",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/demo-seed",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/demo-seed\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "demo-seed",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/demo-seed.ts",
			"pathname": "/workspace/api/demo-seed",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/documents",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/documents\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "documents",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/documents.ts",
			"pathname": "/workspace/api/documents",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/full-seed",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/full-seed\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "full-seed",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/full-seed.ts",
			"pathname": "/workspace/api/full-seed",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/milestone-readiness",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/milestone-readiness\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "milestone-readiness",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/milestone-readiness.ts",
			"pathname": "/workspace/api/milestone-readiness",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/milestone-readiness-integration",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/milestone-readiness-integration\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "milestone-readiness-integration",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/milestone-readiness-integration.ts",
			"pathname": "/workspace/api/milestone-readiness-integration",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/milestone-readiness-requirements",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/milestone-readiness-requirements\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "milestone-readiness-requirements",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/milestone-readiness-requirements.ts",
			"pathname": "/workspace/api/milestone-readiness-requirements",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/milestone-readiness-rules",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/milestone-readiness-rules\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "milestone-readiness-rules",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/milestone-readiness-rules.ts",
			"pathname": "/workspace/api/milestone-readiness-rules",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/my-work",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/my-work\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "my-work",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/my-work.ts",
			"pathname": "/workspace/api/my-work",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/my-work-commercial",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/my-work-commercial\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "my-work-commercial",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/my-work-commercial.ts",
			"pathname": "/workspace/api/my-work-commercial",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/my-work-driver",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/my-work-driver\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "my-work-driver",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/my-work-driver.ts",
			"pathname": "/workspace/api/my-work-driver",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/my-work-management",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/my-work-management\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "my-work-management",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/my-work-management.ts",
			"pathname": "/workspace/api/my-work-management",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/my-work-management-portfolio",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/my-work-management-portfolio\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "my-work-management-portfolio",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/my-work-management-portfolio.ts",
			"pathname": "/workspace/api/my-work-management-portfolio",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/my-work-pending-execution",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/my-work-pending-execution\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "my-work-pending-execution",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/my-work-pending-execution.ts",
			"pathname": "/workspace/api/my-work-pending-execution",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/my-work-portfolio",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/my-work-portfolio\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "my-work-portfolio",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/my-work-portfolio.ts",
			"pathname": "/workspace/api/my-work-portfolio",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/my-work-reviewer",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/my-work-reviewer\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "my-work-reviewer",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/my-work-reviewer.ts",
			"pathname": "/workspace/api/my-work-reviewer",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/notifications-dispatch",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/notifications-dispatch\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "notifications-dispatch",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/notifications-dispatch.ts",
			"pathname": "/workspace/api/notifications-dispatch",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/project-activities",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/project-activities\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "project-activities",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/project-activities.ts",
			"pathname": "/workspace/api/project-activities",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/project-chat",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/project-chat\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "project-chat",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/project-chat.ts",
			"pathname": "/workspace/api/project-chat",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/project-detail",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/project-detail\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "project-detail",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/project-detail.ts",
			"pathname": "/workspace/api/project-detail",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/project-documents",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/project-documents\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "project-documents",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/project-documents.ts",
			"pathname": "/workspace/api/project-documents",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/project-instances",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/project-instances\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "project-instances",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/project-instances.ts",
			"pathname": "/workspace/api/project-instances",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/project-report-export",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/project-report-export\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "project-report-export",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/project-report-export.ts",
			"pathname": "/workspace/api/project-report-export",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/project-risk",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/project-risk\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "project-risk",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/project-risk.ts",
			"pathname": "/workspace/api/project-risk",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/project-scheduling",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/project-scheduling\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "project-scheduling",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/project-scheduling.ts",
			"pathname": "/workspace/api/project-scheduling",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/project-status-detail",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/project-status-detail\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "project-status-detail",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/project-status-detail.ts",
			"pathname": "/workspace/api/project-status-detail",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/project-team",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/project-team\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "project-team",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/project-team.ts",
			"pathname": "/workspace/api/project-team",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/project-template-mappings",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/project-template-mappings\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "project-template-mappings",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/project-template-mappings.ts",
			"pathname": "/workspace/api/project-template-mappings",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/project-template-milestones",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/project-template-milestones\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "project-template-milestones",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/project-template-milestones.ts",
			"pathname": "/workspace/api/project-template-milestones",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/project-template-validation",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/project-template-validation\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "project-template-validation",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/project-template-validation.ts",
			"pathname": "/workspace/api/project-template-validation",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/project-template-versions",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/project-template-versions\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "project-template-versions",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/project-template-versions.ts",
			"pathname": "/workspace/api/project-template-versions",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/project-templates",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/project-templates\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "project-templates",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/project-templates.ts",
			"pathname": "/workspace/api/project-templates",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/queue",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/queue\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "queue",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/queue.ts",
			"pathname": "/workspace/api/queue",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/reminders",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/reminders\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "reminders",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/reminders.ts",
			"pathname": "/workspace/api/reminders",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/reports",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/reports\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "reports",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/reports.ts",
			"pathname": "/workspace/api/reports",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/rfq-communications",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/rfq-communications\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "rfq-communications",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/rfq-communications.ts",
			"pathname": "/workspace/api/rfq-communications",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/scheduling",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/scheduling\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "scheduling",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/scheduling.ts",
			"pathname": "/workspace/api/scheduling",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/seed-demo-projects",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/seed-demo-projects\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "seed-demo-projects",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/seed-demo-projects.ts",
			"pathname": "/workspace/api/seed-demo-projects",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/seed-demo-users",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/seed-demo-users\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "seed-demo-users",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/seed-demo-users.ts",
			"pathname": "/workspace/api/seed-demo-users",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/seed-uat-demo",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/seed-uat-demo\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "seed-uat-demo",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/seed-uat-demo.ts",
			"pathname": "/workspace/api/seed-uat-demo",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/subscription",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/subscription\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "subscription",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/subscription.ts",
			"pathname": "/workspace/api/subscription",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/template-dependencies",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/template-dependencies\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "template-dependencies",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/template-dependencies.ts",
			"pathname": "/workspace/api/template-dependencies",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/timeline",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/timeline\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "timeline",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/timeline.ts",
			"pathname": "/workspace/api/timeline",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/timeplan-import",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/timeplan-import\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "timeplan-import",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/timeplan-import.ts",
			"pathname": "/workspace/api/timeplan-import",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/upload-test",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/upload-test\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "upload-test",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/upload-test.ts",
			"pathname": "/workspace/api/upload-test",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/api/workflow",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/api\\/workflow\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "workflow",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/api/workflow.ts",
			"pathname": "/workspace/api/workflow",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/approvals",
			"isIndex": true,
			"type": "page",
			"pattern": "^\\/workspace\\/approvals\\/$",
			"segments": [[{
				"content": "workspace",
				"dynamic": false,
				"spread": false
			}], [{
				"content": "approvals",
				"dynamic": false,
				"spread": false
			}]],
			"params": [],
			"component": "src/pages/workspace/approvals/index.astro",
			"pathname": "/workspace/approvals",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/auth/callback",
			"isIndex": false,
			"type": "page",
			"pattern": "^\\/workspace\\/auth\\/callback\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "auth",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "callback",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/auth/callback.astro",
			"pathname": "/workspace/auth/callback",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/auth/google",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/auth\\/google\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "auth",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "google",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/auth/google.ts",
			"pathname": "/workspace/auth/google",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/calculations/api/save",
			"isIndex": false,
			"type": "page",
			"pattern": "^\\/workspace\\/calculations\\/api\\/save\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "calculations",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "api",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "save",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/calculations/api/save.astro",
			"pathname": "/workspace/calculations/api/save",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/calculations/[id]",
			"isIndex": true,
			"type": "page",
			"pattern": "^\\/workspace\\/calculations\\/([^/]+?)\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "calculations",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "id",
					"dynamic": true,
					"spread": false
				}]
			],
			"params": ["id"],
			"component": "src/pages/workspace/calculations/[id]/index.astro",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/calculations",
			"isIndex": true,
			"type": "page",
			"pattern": "^\\/workspace\\/calculations\\/$",
			"segments": [[{
				"content": "workspace",
				"dynamic": false,
				"spread": false
			}], [{
				"content": "calculations",
				"dynamic": false,
				"spread": false
			}]],
			"params": [],
			"component": "src/pages/workspace/calculations/index.astro",
			"pathname": "/workspace/calculations",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/customers/compare",
			"isIndex": false,
			"type": "page",
			"pattern": "^\\/workspace\\/customers\\/compare\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "customers",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "compare",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/customers/compare.astro",
			"pathname": "/workspace/customers/compare",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/customers/intelligence",
			"isIndex": false,
			"type": "page",
			"pattern": "^\\/workspace\\/customers\\/intelligence\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "customers",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "intelligence",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/customers/intelligence.astro",
			"pathname": "/workspace/customers/intelligence",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/customers/[id]",
			"isIndex": true,
			"type": "page",
			"pattern": "^\\/workspace\\/customers\\/([^/]+?)\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "customers",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "id",
					"dynamic": true,
					"spread": false
				}]
			],
			"params": ["id"],
			"component": "src/pages/workspace/customers/[id]/index.astro",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/customers",
			"isIndex": true,
			"type": "page",
			"pattern": "^\\/workspace\\/customers\\/$",
			"segments": [[{
				"content": "workspace",
				"dynamic": false,
				"spread": false
			}], [{
				"content": "customers",
				"dynamic": false,
				"spread": false
			}]],
			"params": [],
			"component": "src/pages/workspace/customers/index.astro",
			"pathname": "/workspace/customers",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/demo-tour",
			"isIndex": false,
			"type": "page",
			"pattern": "^\\/workspace\\/demo-tour\\/$",
			"segments": [[{
				"content": "workspace",
				"dynamic": false,
				"spread": false
			}], [{
				"content": "demo-tour",
				"dynamic": false,
				"spread": false
			}]],
			"params": [],
			"component": "src/pages/workspace/demo-tour.astro",
			"pathname": "/workspace/demo-tour",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/documents",
			"isIndex": true,
			"type": "page",
			"pattern": "^\\/workspace\\/documents\\/$",
			"segments": [[{
				"content": "workspace",
				"dynamic": false,
				"spread": false
			}], [{
				"content": "documents",
				"dynamic": false,
				"spread": false
			}]],
			"params": [],
			"component": "src/pages/workspace/documents/index.astro",
			"pathname": "/workspace/documents",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/forgot-password",
			"isIndex": true,
			"type": "page",
			"pattern": "^\\/workspace\\/forgot-password\\/$",
			"segments": [[{
				"content": "workspace",
				"dynamic": false,
				"spread": false
			}], [{
				"content": "forgot-password",
				"dynamic": false,
				"spread": false
			}]],
			"params": [],
			"component": "src/pages/workspace/forgot-password/index.astro",
			"pathname": "/workspace/forgot-password",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/invitations",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/invitations\\/$",
			"segments": [[{
				"content": "workspace",
				"dynamic": false,
				"spread": false
			}], [{
				"content": "invitations",
				"dynamic": false,
				"spread": false
			}]],
			"params": [],
			"component": "src/pages/workspace/invitations.ts",
			"pathname": "/workspace/invitations",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/invite/accept",
			"isIndex": true,
			"type": "page",
			"pattern": "^\\/workspace\\/invite\\/accept\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "invite",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "accept",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/invite/accept/index.astro",
			"pathname": "/workspace/invite/accept",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/join",
			"isIndex": false,
			"type": "page",
			"pattern": "^\\/workspace\\/join\\/$",
			"segments": [[{
				"content": "workspace",
				"dynamic": false,
				"spread": false
			}], [{
				"content": "join",
				"dynamic": false,
				"spread": false
			}]],
			"params": [],
			"component": "src/pages/workspace/join.astro",
			"pathname": "/workspace/join",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/login",
			"isIndex": true,
			"type": "page",
			"pattern": "^\\/workspace\\/login\\/$",
			"segments": [[{
				"content": "workspace",
				"dynamic": false,
				"spread": false
			}], [{
				"content": "login",
				"dynamic": false,
				"spread": false
			}]],
			"params": [],
			"component": "src/pages/workspace/login/index.astro",
			"pathname": "/workspace/login",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/logout",
			"isIndex": true,
			"type": "page",
			"pattern": "^\\/workspace\\/logout\\/$",
			"segments": [[{
				"content": "workspace",
				"dynamic": false,
				"spread": false
			}], [{
				"content": "logout",
				"dynamic": false,
				"spread": false
			}]],
			"params": [],
			"component": "src/pages/workspace/logout/index.astro",
			"pathname": "/workspace/logout",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/my-work",
			"isIndex": true,
			"type": "page",
			"pattern": "^\\/workspace\\/my-work\\/$",
			"segments": [[{
				"content": "workspace",
				"dynamic": false,
				"spread": false
			}], [{
				"content": "my-work",
				"dynamic": false,
				"spread": false
			}]],
			"params": [],
			"component": "src/pages/workspace/my-work/index.astro",
			"pathname": "/workspace/my-work",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/notifications",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/notifications\\/$",
			"segments": [[{
				"content": "workspace",
				"dynamic": false,
				"spread": false
			}], [{
				"content": "notifications",
				"dynamic": false,
				"spread": false
			}]],
			"params": [],
			"component": "src/pages/workspace/notifications.ts",
			"pathname": "/workspace/notifications",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/onboarding/skip",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/onboarding\\/skip\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "onboarding",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "skip",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/onboarding/skip.ts",
			"pathname": "/workspace/onboarding/skip",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/onboarding",
			"isIndex": true,
			"type": "page",
			"pattern": "^\\/workspace\\/onboarding\\/$",
			"segments": [[{
				"content": "workspace",
				"dynamic": false,
				"spread": false
			}], [{
				"content": "onboarding",
				"dynamic": false,
				"spread": false
			}]],
			"params": [],
			"component": "src/pages/workspace/onboarding/index.astro",
			"pathname": "/workspace/onboarding",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/projects/new",
			"isIndex": false,
			"type": "page",
			"pattern": "^\\/workspace\\/projects\\/new\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "projects",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "new",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/projects/new.astro",
			"pathname": "/workspace/projects/new",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/projects/[id]/activities/[activityId]",
			"isIndex": true,
			"type": "page",
			"pattern": "^\\/workspace\\/projects\\/([^/]+?)\\/activities\\/([^/]+?)\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "projects",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "id",
					"dynamic": true,
					"spread": false
				}],
				[{
					"content": "activities",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "activityId",
					"dynamic": true,
					"spread": false
				}]
			],
			"params": ["id", "activityId"],
			"component": "src/pages/workspace/projects/[id]/activities/[activityId]/index.astro",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/projects/[id]/chat",
			"isIndex": true,
			"type": "page",
			"pattern": "^\\/workspace\\/projects\\/([^/]+?)\\/chat\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "projects",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "id",
					"dynamic": true,
					"spread": false
				}],
				[{
					"content": "chat",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": ["id"],
			"component": "src/pages/workspace/projects/[id]/chat/index.astro",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/projects/[id]",
			"isIndex": true,
			"type": "page",
			"pattern": "^\\/workspace\\/projects\\/([^/]+?)\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "projects",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "id",
					"dynamic": true,
					"spread": false
				}]
			],
			"params": ["id"],
			"component": "src/pages/workspace/projects/[id]/index.astro",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/projects",
			"isIndex": true,
			"type": "page",
			"pattern": "^\\/workspace\\/projects\\/$",
			"segments": [[{
				"content": "workspace",
				"dynamic": false,
				"spread": false
			}], [{
				"content": "projects",
				"dynamic": false,
				"spread": false
			}]],
			"params": [],
			"component": "src/pages/workspace/projects/index.astro",
			"pathname": "/workspace/projects",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/queue",
			"isIndex": true,
			"type": "page",
			"pattern": "^\\/workspace\\/queue\\/$",
			"segments": [[{
				"content": "workspace",
				"dynamic": false,
				"spread": false
			}], [{
				"content": "queue",
				"dynamic": false,
				"spread": false
			}]],
			"params": [],
			"component": "src/pages/workspace/queue/index.astro",
			"pathname": "/workspace/queue",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/queue-test",
			"isIndex": false,
			"type": "page",
			"pattern": "^\\/workspace\\/queue-test\\/$",
			"segments": [[{
				"content": "workspace",
				"dynamic": false,
				"spread": false
			}], [{
				"content": "queue-test",
				"dynamic": false,
				"spread": false
			}]],
			"params": [],
			"component": "src/pages/workspace/queue-test.astro",
			"pathname": "/workspace/queue-test",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/reports",
			"isIndex": true,
			"type": "page",
			"pattern": "^\\/workspace\\/reports\\/$",
			"segments": [[{
				"content": "workspace",
				"dynamic": false,
				"spread": false
			}], [{
				"content": "reports",
				"dynamic": false,
				"spread": false
			}]],
			"params": [],
			"component": "src/pages/workspace/reports/index.astro",
			"pathname": "/workspace/reports",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/resend-invite",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/resend-invite\\/$",
			"segments": [[{
				"content": "workspace",
				"dynamic": false,
				"spread": false
			}], [{
				"content": "resend-invite",
				"dynamic": false,
				"spread": false
			}]],
			"params": [],
			"component": "src/pages/workspace/resend-invite.ts",
			"pathname": "/workspace/resend-invite",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/reset-password",
			"isIndex": true,
			"type": "page",
			"pattern": "^\\/workspace\\/reset-password\\/$",
			"segments": [[{
				"content": "workspace",
				"dynamic": false,
				"spread": false
			}], [{
				"content": "reset-password",
				"dynamic": false,
				"spread": false
			}]],
			"params": [],
			"component": "src/pages/workspace/reset-password/index.astro",
			"pathname": "/workspace/reset-password",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/rfqs/costing-audit",
			"isIndex": false,
			"type": "page",
			"pattern": "^\\/workspace\\/rfqs\\/costing-audit\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "rfqs",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "costing-audit",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/rfqs/costing-audit.astro",
			"pathname": "/workspace/rfqs/costing-audit",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/rfqs/new",
			"isIndex": false,
			"type": "page",
			"pattern": "^\\/workspace\\/rfqs\\/new\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "rfqs",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "new",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/rfqs/new.astro",
			"pathname": "/workspace/rfqs/new",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/rfqs/pipeline",
			"isIndex": false,
			"type": "page",
			"pattern": "^\\/workspace\\/rfqs\\/pipeline\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "rfqs",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "pipeline",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/rfqs/pipeline.astro",
			"pathname": "/workspace/rfqs/pipeline",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/rfqs/reviews",
			"isIndex": false,
			"type": "page",
			"pattern": "^\\/workspace\\/rfqs\\/reviews\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "rfqs",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "reviews",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/rfqs/reviews.astro",
			"pathname": "/workspace/rfqs/reviews",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/rfqs/[id]/attachments/[attachmentId]",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/rfqs\\/([^/]+?)\\/attachments\\/([^/]+?)\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "rfqs",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "id",
					"dynamic": true,
					"spread": false
				}],
				[{
					"content": "attachments",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "attachmentId",
					"dynamic": true,
					"spread": false
				}]
			],
			"params": ["id", "attachmentId"],
			"component": "src/pages/workspace/rfqs/[id]/attachments/[attachmentId].ts",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/rfqs/[id]/costing/[sheetId]",
			"isIndex": false,
			"type": "page",
			"pattern": "^\\/workspace\\/rfqs\\/([^/]+?)\\/costing\\/([^/]+?)\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "rfqs",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "id",
					"dynamic": true,
					"spread": false
				}],
				[{
					"content": "costing",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "sheetId",
					"dynamic": true,
					"spread": false
				}]
			],
			"params": ["id", "sheetId"],
			"component": "src/pages/workspace/rfqs/[id]/costing/[sheetId].astro",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/rfqs/[id]/costing",
			"isIndex": true,
			"type": "page",
			"pattern": "^\\/workspace\\/rfqs\\/([^/]+?)\\/costing\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "rfqs",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "id",
					"dynamic": true,
					"spread": false
				}],
				[{
					"content": "costing",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": ["id"],
			"component": "src/pages/workspace/rfqs/[id]/costing/index.astro",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/rfqs/[id]/documents/commercial-quotation",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/rfqs\\/([^/]+?)\\/documents\\/commercial-quotation\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "rfqs",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "id",
					"dynamic": true,
					"spread": false
				}],
				[{
					"content": "documents",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "commercial-quotation",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": ["id"],
			"component": "src/pages/workspace/rfqs/[id]/documents/commercial-quotation.ts",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/rfqs/[id]/documents/customer-pricing",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/rfqs\\/([^/]+?)\\/documents\\/customer-pricing\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "rfqs",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "id",
					"dynamic": true,
					"spread": false
				}],
				[{
					"content": "documents",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "customer-pricing",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": ["id"],
			"component": "src/pages/workspace/rfqs/[id]/documents/customer-pricing.ts",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/rfqs/[id]/documents/customer-pricing-quote",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/rfqs\\/([^/]+?)\\/documents\\/customer-pricing-quote\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "rfqs",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "id",
					"dynamic": true,
					"spread": false
				}],
				[{
					"content": "documents",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "customer-pricing-quote",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": ["id"],
			"component": "src/pages/workspace/rfqs/[id]/documents/customer-pricing-quote.ts",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/rfqs/[id]/documents/department-handoff",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/rfqs\\/([^/]+?)\\/documents\\/department-handoff\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "rfqs",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "id",
					"dynamic": true,
					"spread": false
				}],
				[{
					"content": "documents",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "department-handoff",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": ["id"],
			"component": "src/pages/workspace/rfqs/[id]/documents/department-handoff.ts",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/rfqs/[id]/documents/dept/[slug]",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/rfqs\\/([^/]+?)\\/documents\\/dept\\/([^/]+?)\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "rfqs",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "id",
					"dynamic": true,
					"spread": false
				}],
				[{
					"content": "documents",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "dept",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "slug",
					"dynamic": true,
					"spread": false
				}]
			],
			"params": ["id", "slug"],
			"component": "src/pages/workspace/rfqs/[id]/documents/dept/[slug].ts",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/rfqs/[id]/documents/download-all",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/rfqs\\/([^/]+?)\\/documents\\/download-all\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "rfqs",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "id",
					"dynamic": true,
					"spread": false
				}],
				[{
					"content": "documents",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "download-all",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": ["id"],
			"component": "src/pages/workspace/rfqs/[id]/documents/download-all.ts",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/rfqs/[id]/documents/management-review",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/rfqs\\/([^/]+?)\\/documents\\/management-review\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "rfqs",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "id",
					"dynamic": true,
					"spread": false
				}],
				[{
					"content": "documents",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "management-review",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": ["id"],
			"component": "src/pages/workspace/rfqs/[id]/documents/management-review.ts",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/rfqs/[id]/documents/material-review",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/rfqs\\/([^/]+?)\\/documents\\/material-review\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "rfqs",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "id",
					"dynamic": true,
					"spread": false
				}],
				[{
					"content": "documents",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "material-review",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": ["id"],
			"component": "src/pages/workspace/rfqs/[id]/documents/material-review.ts",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/rfqs/[id]/documents/mfg-review",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/rfqs\\/([^/]+?)\\/documents\\/mfg-review\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "rfqs",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "id",
					"dynamic": true,
					"spread": false
				}],
				[{
					"content": "documents",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "mfg-review",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": ["id"],
			"component": "src/pages/workspace/rfqs/[id]/documents/mfg-review.ts",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/rfqs/[id]/documents/pd-consolidation",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/rfqs\\/([^/]+?)\\/documents\\/pd-consolidation\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "rfqs",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "id",
					"dynamic": true,
					"spread": false
				}],
				[{
					"content": "documents",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "pd-consolidation",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": ["id"],
			"component": "src/pages/workspace/rfqs/[id]/documents/pd-consolidation.ts",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/rfqs/[id]/documents/quote-ready",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/rfqs\\/([^/]+?)\\/documents\\/quote-ready\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "rfqs",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "id",
					"dynamic": true,
					"spread": false
				}],
				[{
					"content": "documents",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "quote-ready",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": ["id"],
			"component": "src/pages/workspace/rfqs/[id]/documents/quote-ready.ts",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/rfqs/[id]/documents/quote-revisions",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/rfqs\\/([^/]+?)\\/documents\\/quote-revisions\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "rfqs",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "id",
					"dynamic": true,
					"spread": false
				}],
				[{
					"content": "documents",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "quote-revisions",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": ["id"],
			"component": "src/pages/workspace/rfqs/[id]/documents/quote-revisions.ts",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/rfqs/[id]/documents/quote-submitted",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/rfqs\\/([^/]+?)\\/documents\\/quote-submitted\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "rfqs",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "id",
					"dynamic": true,
					"spread": false
				}],
				[{
					"content": "documents",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "quote-submitted",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": ["id"],
			"component": "src/pages/workspace/rfqs/[id]/documents/quote-submitted.ts",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/rfqs/[id]/documents/response-summary",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/rfqs\\/([^/]+?)\\/documents\\/response-summary\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "rfqs",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "id",
					"dynamic": true,
					"spread": false
				}],
				[{
					"content": "documents",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "response-summary",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": ["id"],
			"component": "src/pages/workspace/rfqs/[id]/documents/response-summary.ts",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/rfqs/[id]/documents/sourcing-review",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/rfqs\\/([^/]+?)\\/documents\\/sourcing-review\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "rfqs",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "id",
					"dynamic": true,
					"spread": false
				}],
				[{
					"content": "documents",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "sourcing-review",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": ["id"],
			"component": "src/pages/workspace/rfqs/[id]/documents/sourcing-review.ts",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/rfqs/[id]/documents/tool-eng-review",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/rfqs\\/([^/]+?)\\/documents\\/tool-eng-review\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "rfqs",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "id",
					"dynamic": true,
					"spread": false
				}],
				[{
					"content": "documents",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "tool-eng-review",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": ["id"],
			"component": "src/pages/workspace/rfqs/[id]/documents/tool-eng-review.ts",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/rfqs/[id]/documents/[param]",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/rfqs\\/([^/]+?)\\/documents\\/([^/]+?)\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "rfqs",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "id",
					"dynamic": true,
					"spread": false
				}],
				[{
					"content": "documents",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "param",
					"dynamic": true,
					"spread": false
				}]
			],
			"params": ["id", "param"],
			"component": "src/pages/workspace/rfqs/[id]/documents/[param].ts",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/rfqs/[id]/documents",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/rfqs\\/([^/]+?)\\/documents\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "rfqs",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "id",
					"dynamic": true,
					"spread": false
				}],
				[{
					"content": "documents",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": ["id"],
			"component": "src/pages/workspace/rfqs/[id]/documents.ts",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/rfqs/[id]/quotations",
			"isIndex": false,
			"type": "page",
			"pattern": "^\\/workspace\\/rfqs\\/([^/]+?)\\/quotations\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "rfqs",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "id",
					"dynamic": true,
					"spread": false
				}],
				[{
					"content": "quotations",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": ["id"],
			"component": "src/pages/workspace/rfqs/[id]/quotations.astro",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/rfqs/[id]/review-files/[fileId]",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/rfqs\\/([^/]+?)\\/review-files\\/([^/]+?)\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "rfqs",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "id",
					"dynamic": true,
					"spread": false
				}],
				[{
					"content": "review-files",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "fileId",
					"dynamic": true,
					"spread": false
				}]
			],
			"params": ["id", "fileId"],
			"component": "src/pages/workspace/rfqs/[id]/review-files/[fileId].ts",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/rfqs/[id]/workflow",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/rfqs\\/([^/]+?)\\/workflow\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "rfqs",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "id",
					"dynamic": true,
					"spread": false
				}],
				[{
					"content": "workflow",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": ["id"],
			"component": "src/pages/workspace/rfqs/[id]/workflow.ts",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/rfqs/[id]",
			"isIndex": true,
			"type": "page",
			"pattern": "^\\/workspace\\/rfqs\\/([^/]+?)\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "rfqs",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "id",
					"dynamic": true,
					"spread": false
				}]
			],
			"params": ["id"],
			"component": "src/pages/workspace/rfqs/[id]/index.astro",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/rfqs",
			"isIndex": true,
			"type": "page",
			"pattern": "^\\/workspace\\/rfqs\\/$",
			"segments": [[{
				"content": "workspace",
				"dynamic": false,
				"spread": false
			}], [{
				"content": "rfqs",
				"dynamic": false,
				"spread": false
			}]],
			"params": [],
			"component": "src/pages/workspace/rfqs/index.astro",
			"pathname": "/workspace/rfqs",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/search",
			"isIndex": true,
			"type": "page",
			"pattern": "^\\/workspace\\/search\\/$",
			"segments": [[{
				"content": "workspace",
				"dynamic": false,
				"spread": false
			}], [{
				"content": "search",
				"dynamic": false,
				"spread": false
			}]],
			"params": [],
			"component": "src/pages/workspace/search/index.astro",
			"pathname": "/workspace/search",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/seed-demo",
			"isIndex": false,
			"type": "endpoint",
			"pattern": "^\\/workspace\\/seed-demo\\/$",
			"segments": [[{
				"content": "workspace",
				"dynamic": false,
				"spread": false
			}], [{
				"content": "seed-demo",
				"dynamic": false,
				"spread": false
			}]],
			"params": [],
			"component": "src/pages/workspace/seed-demo.ts",
			"pathname": "/workspace/seed-demo",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/settings/audit-logs",
			"isIndex": false,
			"type": "page",
			"pattern": "^\\/workspace\\/settings\\/audit-logs\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "settings",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "audit-logs",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/settings/audit-logs.astro",
			"pathname": "/workspace/settings/audit-logs",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/settings/calendars/[id]/exceptions",
			"isIndex": true,
			"type": "page",
			"pattern": "^\\/workspace\\/settings\\/calendars\\/([^/]+?)\\/exceptions\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "settings",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "calendars",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "id",
					"dynamic": true,
					"spread": false
				}],
				[{
					"content": "exceptions",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": ["id"],
			"component": "src/pages/workspace/settings/calendars/[id]/exceptions/index.astro",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/settings/calendars/[id]",
			"isIndex": false,
			"type": "page",
			"pattern": "^\\/workspace\\/settings\\/calendars\\/([^/]+?)\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "settings",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "calendars",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "id",
					"dynamic": true,
					"spread": false
				}]
			],
			"params": ["id"],
			"component": "src/pages/workspace/settings/calendars/[id].astro",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/settings/calendars",
			"isIndex": true,
			"type": "page",
			"pattern": "^\\/workspace\\/settings\\/calendars\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "settings",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "calendars",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/settings/calendars/index.astro",
			"pathname": "/workspace/settings/calendars",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/settings/customer-team-mapping",
			"isIndex": false,
			"type": "page",
			"pattern": "^\\/workspace\\/settings\\/customer-team-mapping\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "settings",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "customer-team-mapping",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/settings/customer-team-mapping.astro",
			"pathname": "/workspace/settings/customer-team-mapping",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/settings/departments",
			"isIndex": false,
			"type": "page",
			"pattern": "^\\/workspace\\/settings\\/departments\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "settings",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "departments",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/settings/departments.astro",
			"pathname": "/workspace/settings/departments",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/settings/project-team-mapping",
			"isIndex": false,
			"type": "page",
			"pattern": "^\\/workspace\\/settings\\/project-team-mapping\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "settings",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "project-team-mapping",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/settings/project-team-mapping.astro",
			"pathname": "/workspace/settings/project-team-mapping",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/settings/project-template-milestones",
			"isIndex": false,
			"type": "page",
			"pattern": "^\\/workspace\\/settings\\/project-template-milestones\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "settings",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "project-template-milestones",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/settings/project-template-milestones.astro",
			"pathname": "/workspace/settings/project-template-milestones",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/settings/project-template-validation",
			"isIndex": false,
			"type": "page",
			"pattern": "^\\/workspace\\/settings\\/project-template-validation\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "settings",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "project-template-validation",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/settings/project-template-validation.astro",
			"pathname": "/workspace/settings/project-template-validation",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/settings/project-template-versions",
			"isIndex": false,
			"type": "page",
			"pattern": "^\\/workspace\\/settings\\/project-template-versions\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "settings",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "project-template-versions",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/settings/project-template-versions.astro",
			"pathname": "/workspace/settings/project-template-versions",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/settings/project-templates",
			"isIndex": false,
			"type": "page",
			"pattern": "^\\/workspace\\/settings\\/project-templates\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "settings",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "project-templates",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/settings/project-templates.astro",
			"pathname": "/workspace/settings/project-templates",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/settings/rfq-project-mapping",
			"isIndex": false,
			"type": "page",
			"pattern": "^\\/workspace\\/settings\\/rfq-project-mapping\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "settings",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "rfq-project-mapping",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/settings/rfq-project-mapping.astro",
			"pathname": "/workspace/settings/rfq-project-mapping",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/settings/team",
			"isIndex": false,
			"type": "page",
			"pattern": "^\\/workspace\\/settings\\/team\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "settings",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "team",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/settings/team.astro",
			"pathname": "/workspace/settings/team",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/settings/templates",
			"isIndex": false,
			"type": "page",
			"pattern": "^\\/workspace\\/settings\\/templates\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "settings",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "templates",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/settings/templates.astro",
			"pathname": "/workspace/settings/templates",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/settings/workflow-templates",
			"isIndex": false,
			"type": "page",
			"pattern": "^\\/workspace\\/settings\\/workflow-templates\\/$",
			"segments": [
				[{
					"content": "workspace",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "settings",
					"dynamic": false,
					"spread": false
				}],
				[{
					"content": "workflow-templates",
					"dynamic": false,
					"spread": false
				}]
			],
			"params": [],
			"component": "src/pages/workspace/settings/workflow-templates.astro",
			"pathname": "/workspace/settings/workflow-templates",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/settings",
			"isIndex": true,
			"type": "page",
			"pattern": "^\\/workspace\\/settings\\/$",
			"segments": [[{
				"content": "workspace",
				"dynamic": false,
				"spread": false
			}], [{
				"content": "settings",
				"dynamic": false,
				"spread": false
			}]],
			"params": [],
			"component": "src/pages/workspace/settings/index.astro",
			"pathname": "/workspace/settings",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/signup",
			"isIndex": true,
			"type": "page",
			"pattern": "^\\/workspace\\/signup\\/$",
			"segments": [[{
				"content": "workspace",
				"dynamic": false,
				"spread": false
			}], [{
				"content": "signup",
				"dynamic": false,
				"spread": false
			}]],
			"params": [],
			"component": "src/pages/workspace/signup/index.astro",
			"pathname": "/workspace/signup",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace/tasks",
			"isIndex": true,
			"type": "page",
			"pattern": "^\\/workspace\\/tasks\\/$",
			"segments": [[{
				"content": "workspace",
				"dynamic": false,
				"spread": false
			}], [{
				"content": "tasks",
				"dynamic": false,
				"spread": false
			}]],
			"params": [],
			"component": "src/pages/workspace/tasks/index.astro",
			"pathname": "/workspace/tasks",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	},
	{
		"file": "",
		"links": [],
		"scripts": [],
		"styles": [],
		"routeData": {
			"route": "/workspace",
			"isIndex": true,
			"type": "page",
			"pattern": "^\\/workspace\\/$",
			"segments": [[{
				"content": "workspace",
				"dynamic": false,
				"spread": false
			}]],
			"params": [],
			"component": "src/pages/workspace/index.astro",
			"pathname": "/workspace",
			"prerender": false,
			"fallbackRoutes": [],
			"distURL": [],
			"origin": "project",
			"_meta": { "trailingSlash": "always" }
		}
	}
].map(deserializeRouteInfo);
//#endregion
//#region \0virtual:astro:pages
var _page0 = () => import("./chunks/image-passthrough-endpoint_C0IXVIn_.mjs");
var _page1 = () => import("./chunks/bom-cost-calculator-part2_CRlXPtb2.mjs");
var _page2 = () => import("./chunks/bom-cost-calculator-part3_BIz9weNY.mjs");
var _page3 = () => import("./chunks/403_D1PkbWIN.mjs");
var _page4 = () => import("./chunks/access-request_CphHViZ7.mjs");
var _page5 = () => import("./chunks/index_CpJqPS9L.mjs");
var _page6 = () => import("./chunks/activity-approvals_BaqBGksT.mjs");
var _page7 = () => import("./chunks/activity-communications_BAtY3MwV.mjs");
var _page8 = () => import("./chunks/activity-evidence_CpdmL_Rd.mjs");
var _page9 = () => import("./chunks/activity-formats_CcruQc7g.mjs");
var _page10 = () => import("./chunks/activity-planning_BfMepOL2.mjs");
var _page11 = () => import("./chunks/activity-workspace_CKA45VlV.mjs");
var _page12 = () => import("./chunks/analytics_UnVwS9de.mjs");
var _page13 = () => import("./chunks/calendars_BridSxhP.mjs");
var _page14 = () => import("./chunks/costing_tVPc4CeY.mjs");
var _page15 = () => import("./chunks/customer-intelligence_DDGRqRKH.mjs");
var _page16 = () => import("./chunks/customer-search_jlHyunOi.mjs");
var _page17 = () => import("./chunks/demo-seed_D-BMDVGq.mjs");
var _page18 = () => import("./chunks/documents_Bl2GI86Y.mjs");
var _page19 = () => import("./chunks/full-seed_COIt6mtb.mjs");
var _page20 = () => import("./chunks/milestone-readiness_CBKueXWc.mjs");
var _page21 = () => import("./chunks/milestone-readiness-integration_ffBjU9fG.mjs");
var _page22 = () => import("./chunks/milestone-readiness-requirements_BaOiHpIR.mjs");
var _page23 = () => import("./chunks/milestone-readiness-rules_CpfGOq89.mjs");
var _page24 = () => import("./chunks/my-work_EQKEnW8H.mjs");
var _page25 = () => import("./chunks/my-work-commercial_BRHByBG6.mjs");
var _page26 = () => import("./chunks/my-work-driver_ChsBrZXa.mjs");
var _page27 = () => import("./chunks/my-work-management_-4otgZJn.mjs");
var _page28 = () => import("./chunks/my-work-management-portfolio_DJEldEeR.mjs");
var _page29 = () => import("./chunks/my-work-pending-execution_DarQd4DN.mjs");
var _page30 = () => import("./chunks/my-work-portfolio_BCGbHjPA.mjs");
var _page31 = () => import("./chunks/my-work-reviewer_CKsMYxHF.mjs");
var _page32 = () => import("./chunks/notifications-dispatch_DiKWb62Y.mjs");
var _page33 = () => import("./chunks/project-activities_CtTnqlZR.mjs");
var _page34 = () => import("./chunks/project-chat_DSeveZ_q.mjs");
var _page35 = () => import("./chunks/project-detail_E1PQropd.mjs");
var _page36 = () => import("./chunks/project-documents_aFdmd4_0.mjs");
var _page37 = () => import("./chunks/project-instances_WZ3rrAc-.mjs");
var _page38 = () => import("./chunks/project-report-export_CK15mdr6.mjs");
var _page39 = () => import("./chunks/project-risk_C2wtNjZo.mjs");
var _page40 = () => import("./chunks/project-scheduling_D16sjBL0.mjs");
var _page41 = () => import("./chunks/project-status-detail_DZq2c_JQ.mjs");
var _page42 = () => import("./chunks/project-team_xLk3Y9f4.mjs");
var _page43 = () => import("./chunks/project-template-mappings_HRXBbrld.mjs");
var _page44 = () => import("./chunks/project-template-milestones_CJNT8WgN.mjs");
var _page45 = () => import("./chunks/project-template-validation_D91UBXiG.mjs");
var _page46 = () => import("./chunks/project-template-versions_uDo-E7Tq.mjs");
var _page47 = () => import("./chunks/project-templates_BHfn4yXG.mjs");
var _page48 = () => import("./chunks/queue_B_QVTrcL.mjs");
var _page49 = () => import("./chunks/reminders_oo9b4OYa.mjs");
var _page50 = () => import("./chunks/reports_CiXtAS5b.mjs");
var _page51 = () => import("./chunks/rfq-communications_CaLMyM4i.mjs");
var _page52 = () => import("./chunks/scheduling_Cng6J4jS.mjs");
var _page53 = () => import("./chunks/seed-demo-projects_1c_HrDaG.mjs");
var _page54 = () => import("./chunks/seed-demo-users_D_yOEpbh.mjs");
var _page55 = () => import("./chunks/seed-uat-demo_l8Z3qmVn.mjs");
var _page56 = () => import("./chunks/subscription_BQc45UrC.mjs");
var _page57 = () => import("./chunks/template-dependencies_KPCGtcIm.mjs");
var _page58 = () => import("./chunks/timeline_BiLEjAbL.mjs");
var _page59 = () => import("./chunks/timeplan-import_CPkfbkTG.mjs");
var _page60 = () => import("./chunks/upload-test_D4GQfQGW.mjs");
var _page61 = () => import("./chunks/workflow_M4VpbEQ7.mjs");
var _page62 = () => import("./chunks/index_tXVwAyV6.mjs");
var _page63 = () => import("./chunks/callback_CjBv5WCi.mjs");
var _page64 = () => import("./chunks/google_C8YZewfm.mjs");
var _page65 = () => import("./chunks/save_qJ2LL92k.mjs");
var _page66 = () => import("./chunks/index_BpsfqZOk.mjs");
var _page67 = () => import("./chunks/index_hjzw1vB2.mjs");
var _page68 = () => import("./chunks/compare_C4mbcp0h.mjs");
var _page69 = () => import("./chunks/intelligence_BsbGY9uo.mjs");
var _page70 = () => import("./chunks/index_CwrSFZph.mjs");
var _page71 = () => import("./chunks/index_Dm3RyZzB.mjs");
var _page72 = () => import("./chunks/demo-tour_OyVNXNsT.mjs");
var _page73 = () => import("./chunks/index_k7rj_omH.mjs");
var _page74 = () => import("./chunks/index_mIrxGyUC.mjs");
var _page75 = () => import("./chunks/invitations_OTAVIHpq.mjs");
var _page76 = () => import("./chunks/index_B9VcXegJ.mjs");
var _page77 = () => import("./chunks/join_C0jA4NcP.mjs");
var _page78 = () => import("./chunks/index_B4SVxU70.mjs");
var _page79 = () => import("./chunks/index_CmDczsqP.mjs");
var _page80 = () => import("./chunks/index_Ciy3rGfF.mjs");
var _page81 = () => import("./chunks/notifications_C_sj65o8.mjs");
var _page82 = () => import("./chunks/skip_fyu09_-z.mjs");
var _page83 = () => import("./chunks/index_PduFinxH.mjs");
var _page84 = () => import("./chunks/new_mFttvqcv.mjs");
var _page85 = () => import("./chunks/index_BM6UFO5k.mjs");
var _page86 = () => import("./chunks/index_CW8qj5Xh.mjs");
var _page87 = () => import("./chunks/index_BFQOzrlq.mjs");
var _page88 = () => import("./chunks/index_sr1SWrIW2.mjs");
var _page89 = () => import("./chunks/index_CbBrY9VT2.mjs");
var _page90 = () => import("./chunks/queue-test_Do_iBFxK.mjs");
var _page91 = () => import("./chunks/index_CtUy-krm.mjs");
var _page92 = () => import("./chunks/resend-invite_NvcJxW8h.mjs");
var _page93 = () => import("./chunks/index_BJ83s4_b.mjs");
var _page94 = () => import("./chunks/costing-audit_BBo8cQAG.mjs");
var _page95 = () => import("./chunks/new_Do8gf92J.mjs");
var _page96 = () => import("./chunks/pipeline_DdVu8IFE.mjs");
var _page97 = () => import("./chunks/reviews_InIbrKY1.mjs");
var _page98 = () => import("./chunks/_attachmentId__CXX5CLb6.mjs");
var _page99 = () => import("./chunks/_sheetId__7Ha4P157.mjs");
var _page100 = () => import("./chunks/index_B4EOE2xM2.mjs");
var _page101 = () => import("./chunks/commercial-quotation_5eI0oaXs.mjs");
var _page102 = () => import("./chunks/customer-pricing_DjvPYi46.mjs");
var _page103 = () => import("./chunks/customer-pricing-quote_C7CZoIkV.mjs");
var _page104 = () => import("./chunks/department-handoff_Dm2OzWx8.mjs");
var _page105 = () => import("./chunks/_slug__DtNVmc-i.mjs");
var _page106 = () => import("./chunks/download-all_DXEpM3oD.mjs");
var _page107 = () => import("./chunks/management-review_BH-Ehr5W.mjs");
var _page108 = () => import("./chunks/material-review_BUnn5VxJ.mjs");
var _page109 = () => import("./chunks/mfg-review_UZDYiDyJ.mjs");
var _page110 = () => import("./chunks/pd-consolidation_P8X90ub1.mjs");
var _page111 = () => import("./chunks/quote-ready_DENXHr01.mjs");
var _page112 = () => import("./chunks/quote-revisions_BE1xe6gE.mjs");
var _page113 = () => import("./chunks/quote-submitted_DYyg6jwR.mjs");
var _page114 = () => import("./chunks/response-summary_DypSsIEr.mjs");
var _page115 = () => import("./chunks/sourcing-review_D3lrtAgD.mjs");
var _page116 = () => import("./chunks/tool-eng-review_5vPkrRVs.mjs");
var _page117 = () => import("./chunks/_param__DO2MqKPT.mjs");
var _page118 = () => import("./chunks/documents_sH6juOcv.mjs");
var _page119 = () => import("./chunks/quotations_CJZh0jbu.mjs");
var _page120 = () => import("./chunks/_fileId__nb5Zf-rr.mjs");
var _page121 = () => import("./chunks/workflow_BHfvDjo2.mjs");
var _page122 = () => import("./chunks/index_BTvsFIof.mjs");
var _page123 = () => import("./chunks/index_CWZB1zCQ.mjs");
var _page124 = () => import("./chunks/index_BjvoARWI.mjs");
var _page125 = () => import("./chunks/seed-demo_BfKbt4Wy.mjs");
var _page126 = () => import("./chunks/audit-logs_BCQa6wvj.mjs");
var _page127 = () => import("./chunks/index_B1MDZfQ6.mjs");
var _page128 = () => import("./chunks/_id__Bc6FbQCr.mjs");
var _page129 = () => import("./chunks/index_C9YsZkDx.mjs");
var _page130 = () => import("./chunks/customer-team-mapping_sXC5HH4j.mjs");
var _page131 = () => import("./chunks/departments_IK2cHP1s.mjs");
var _page132 = () => import("./chunks/project-team-mapping_0q23ecOx.mjs");
var _page133 = () => import("./chunks/project-template-milestones_D1Idfqrj.mjs");
var _page134 = () => import("./chunks/project-template-validation_C0LOTHto.mjs");
var _page135 = () => import("./chunks/project-template-versions_B7fuYD0y.mjs");
var _page136 = () => import("./chunks/project-templates_Deume84K.mjs");
var _page137 = () => import("./chunks/rfq-project-mapping_DnV1xpYd.mjs");
var _page138 = () => import("./chunks/team_D-JQVHwh.mjs");
var _page139 = () => import("./chunks/templates_BzYWXG2q.mjs");
var _page140 = () => import("./chunks/workflow-templates_irzvRVAy.mjs");
var _page141 = () => import("./chunks/index_CCzj7FVC.mjs");
var _page142 = () => import("./chunks/index_BetNBaJU.mjs");
var _page143 = () => import("./chunks/index_DQHpU82P.mjs");
var _page144 = () => import("./chunks/index_E3p63n-2.mjs");
var pageMap = /* @__PURE__ */ new Map([
	["node_modules/@astrojs/cloudflare/dist/entrypoints/image-passthrough-endpoint.js", _page0],
	["src/pages/bom-cost-calculator-part2.astro", _page1],
	["src/pages/bom-cost-calculator-part3.astro", _page2],
	["src/pages/workspace/403.astro", _page3],
	["src/pages/workspace/access-request.ts", _page4],
	["src/pages/workspace/analytics/index.astro", _page5],
	["src/pages/workspace/api/activity-approvals.ts", _page6],
	["src/pages/workspace/api/activity-communications.ts", _page7],
	["src/pages/workspace/api/activity-evidence.ts", _page8],
	["src/pages/workspace/api/activity-formats.ts", _page9],
	["src/pages/workspace/api/activity-planning.ts", _page10],
	["src/pages/workspace/api/activity-workspace.ts", _page11],
	["src/pages/workspace/api/analytics.ts", _page12],
	["src/pages/workspace/api/calendars.ts", _page13],
	["src/pages/workspace/api/costing.ts", _page14],
	["src/pages/workspace/api/customer-intelligence.ts", _page15],
	["src/pages/workspace/api/customer-search.ts", _page16],
	["src/pages/workspace/api/demo-seed.ts", _page17],
	["src/pages/workspace/api/documents.ts", _page18],
	["src/pages/workspace/api/full-seed.ts", _page19],
	["src/pages/workspace/api/milestone-readiness.ts", _page20],
	["src/pages/workspace/api/milestone-readiness-integration.ts", _page21],
	["src/pages/workspace/api/milestone-readiness-requirements.ts", _page22],
	["src/pages/workspace/api/milestone-readiness-rules.ts", _page23],
	["src/pages/workspace/api/my-work.ts", _page24],
	["src/pages/workspace/api/my-work-commercial.ts", _page25],
	["src/pages/workspace/api/my-work-driver.ts", _page26],
	["src/pages/workspace/api/my-work-management.ts", _page27],
	["src/pages/workspace/api/my-work-management-portfolio.ts", _page28],
	["src/pages/workspace/api/my-work-pending-execution.ts", _page29],
	["src/pages/workspace/api/my-work-portfolio.ts", _page30],
	["src/pages/workspace/api/my-work-reviewer.ts", _page31],
	["src/pages/workspace/api/notifications-dispatch.ts", _page32],
	["src/pages/workspace/api/project-activities.ts", _page33],
	["src/pages/workspace/api/project-chat.ts", _page34],
	["src/pages/workspace/api/project-detail.ts", _page35],
	["src/pages/workspace/api/project-documents.ts", _page36],
	["src/pages/workspace/api/project-instances.ts", _page37],
	["src/pages/workspace/api/project-report-export.ts", _page38],
	["src/pages/workspace/api/project-risk.ts", _page39],
	["src/pages/workspace/api/project-scheduling.ts", _page40],
	["src/pages/workspace/api/project-status-detail.ts", _page41],
	["src/pages/workspace/api/project-team.ts", _page42],
	["src/pages/workspace/api/project-template-mappings.ts", _page43],
	["src/pages/workspace/api/project-template-milestones.ts", _page44],
	["src/pages/workspace/api/project-template-validation.ts", _page45],
	["src/pages/workspace/api/project-template-versions.ts", _page46],
	["src/pages/workspace/api/project-templates.ts", _page47],
	["src/pages/workspace/api/queue.ts", _page48],
	["src/pages/workspace/api/reminders.ts", _page49],
	["src/pages/workspace/api/reports.ts", _page50],
	["src/pages/workspace/api/rfq-communications.ts", _page51],
	["src/pages/workspace/api/scheduling.ts", _page52],
	["src/pages/workspace/api/seed-demo-projects.ts", _page53],
	["src/pages/workspace/api/seed-demo-users.ts", _page54],
	["src/pages/workspace/api/seed-uat-demo.ts", _page55],
	["src/pages/workspace/api/subscription.ts", _page56],
	["src/pages/workspace/api/template-dependencies.ts", _page57],
	["src/pages/workspace/api/timeline.ts", _page58],
	["src/pages/workspace/api/timeplan-import.ts", _page59],
	["src/pages/workspace/api/upload-test.ts", _page60],
	["src/pages/workspace/api/workflow.ts", _page61],
	["src/pages/workspace/approvals/index.astro", _page62],
	["src/pages/workspace/auth/callback.astro", _page63],
	["src/pages/workspace/auth/google.ts", _page64],
	["src/pages/workspace/calculations/api/save.astro", _page65],
	["src/pages/workspace/calculations/[id]/index.astro", _page66],
	["src/pages/workspace/calculations/index.astro", _page67],
	["src/pages/workspace/customers/compare.astro", _page68],
	["src/pages/workspace/customers/intelligence.astro", _page69],
	["src/pages/workspace/customers/[id]/index.astro", _page70],
	["src/pages/workspace/customers/index.astro", _page71],
	["src/pages/workspace/demo-tour.astro", _page72],
	["src/pages/workspace/documents/index.astro", _page73],
	["src/pages/workspace/forgot-password/index.astro", _page74],
	["src/pages/workspace/invitations.ts", _page75],
	["src/pages/workspace/invite/accept/index.astro", _page76],
	["src/pages/workspace/join.astro", _page77],
	["src/pages/workspace/login/index.astro", _page78],
	["src/pages/workspace/logout/index.astro", _page79],
	["src/pages/workspace/my-work/index.astro", _page80],
	["src/pages/workspace/notifications.ts", _page81],
	["src/pages/workspace/onboarding/skip.ts", _page82],
	["src/pages/workspace/onboarding/index.astro", _page83],
	["src/pages/workspace/projects/new.astro", _page84],
	["src/pages/workspace/projects/[id]/activities/[activityId]/index.astro", _page85],
	["src/pages/workspace/projects/[id]/chat/index.astro", _page86],
	["src/pages/workspace/projects/[id]/index.astro", _page87],
	["src/pages/workspace/projects/index.astro", _page88],
	["src/pages/workspace/queue/index.astro", _page89],
	["src/pages/workspace/queue-test.astro", _page90],
	["src/pages/workspace/reports/index.astro", _page91],
	["src/pages/workspace/resend-invite.ts", _page92],
	["src/pages/workspace/reset-password/index.astro", _page93],
	["src/pages/workspace/rfqs/costing-audit.astro", _page94],
	["src/pages/workspace/rfqs/new.astro", _page95],
	["src/pages/workspace/rfqs/pipeline.astro", _page96],
	["src/pages/workspace/rfqs/reviews.astro", _page97],
	["src/pages/workspace/rfqs/[id]/attachments/[attachmentId].ts", _page98],
	["src/pages/workspace/rfqs/[id]/costing/[sheetId].astro", _page99],
	["src/pages/workspace/rfqs/[id]/costing/index.astro", _page100],
	["src/pages/workspace/rfqs/[id]/documents/commercial-quotation.ts", _page101],
	["src/pages/workspace/rfqs/[id]/documents/customer-pricing.ts", _page102],
	["src/pages/workspace/rfqs/[id]/documents/customer-pricing-quote.ts", _page103],
	["src/pages/workspace/rfqs/[id]/documents/department-handoff.ts", _page104],
	["src/pages/workspace/rfqs/[id]/documents/dept/[slug].ts", _page105],
	["src/pages/workspace/rfqs/[id]/documents/download-all.ts", _page106],
	["src/pages/workspace/rfqs/[id]/documents/management-review.ts", _page107],
	["src/pages/workspace/rfqs/[id]/documents/material-review.ts", _page108],
	["src/pages/workspace/rfqs/[id]/documents/mfg-review.ts", _page109],
	["src/pages/workspace/rfqs/[id]/documents/pd-consolidation.ts", _page110],
	["src/pages/workspace/rfqs/[id]/documents/quote-ready.ts", _page111],
	["src/pages/workspace/rfqs/[id]/documents/quote-revisions.ts", _page112],
	["src/pages/workspace/rfqs/[id]/documents/quote-submitted.ts", _page113],
	["src/pages/workspace/rfqs/[id]/documents/response-summary.ts", _page114],
	["src/pages/workspace/rfqs/[id]/documents/sourcing-review.ts", _page115],
	["src/pages/workspace/rfqs/[id]/documents/tool-eng-review.ts", _page116],
	["src/pages/workspace/rfqs/[id]/documents/[param].ts", _page117],
	["src/pages/workspace/rfqs/[id]/documents.ts", _page118],
	["src/pages/workspace/rfqs/[id]/quotations.astro", _page119],
	["src/pages/workspace/rfqs/[id]/review-files/[fileId].ts", _page120],
	["src/pages/workspace/rfqs/[id]/workflow.ts", _page121],
	["src/pages/workspace/rfqs/[id]/index.astro", _page122],
	["src/pages/workspace/rfqs/index.astro", _page123],
	["src/pages/workspace/search/index.astro", _page124],
	["src/pages/workspace/seed-demo.ts", _page125],
	["src/pages/workspace/settings/audit-logs.astro", _page126],
	["src/pages/workspace/settings/calendars/[id]/exceptions/index.astro", _page127],
	["src/pages/workspace/settings/calendars/[id].astro", _page128],
	["src/pages/workspace/settings/calendars/index.astro", _page129],
	["src/pages/workspace/settings/customer-team-mapping.astro", _page130],
	["src/pages/workspace/settings/departments.astro", _page131],
	["src/pages/workspace/settings/project-team-mapping.astro", _page132],
	["src/pages/workspace/settings/project-template-milestones.astro", _page133],
	["src/pages/workspace/settings/project-template-validation.astro", _page134],
	["src/pages/workspace/settings/project-template-versions.astro", _page135],
	["src/pages/workspace/settings/project-templates.astro", _page136],
	["src/pages/workspace/settings/rfq-project-mapping.astro", _page137],
	["src/pages/workspace/settings/team.astro", _page138],
	["src/pages/workspace/settings/templates.astro", _page139],
	["src/pages/workspace/settings/workflow-templates.astro", _page140],
	["src/pages/workspace/settings/index.astro", _page141],
	["src/pages/workspace/signup/index.astro", _page142],
	["src/pages/workspace/tasks/index.astro", _page143],
	["src/pages/workspace/index.astro", _page144]
]);
//#endregion
//#region \0virtual:astro:manifest
var _manifest = deserializeManifest({"rootDir":"file:///C:/Sheet%20Metal%20Calculator/","cacheDir":"file:///C:/Sheet%20Metal%20Calculator/node_modules/.astro/","outDir":"file:///C:/Sheet%20Metal%20Calculator/dist/","srcDir":"file:///C:/Sheet%20Metal%20Calculator/src/","publicDir":"file:///C:/Sheet%20Metal%20Calculator/public/","buildClientDir":"file:///C:/Sheet%20Metal%20Calculator/dist/client/","buildServerDir":"file:///C:/Sheet%20Metal%20Calculator/dist/server/","adapterName":"@astrojs/cloudflare","assetsDir":"_astro","routes":[{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"type":"page","component":"_server-islands.astro","params":["name"],"segments":[[{"content":"_server-islands","dynamic":false,"spread":false}],[{"content":"name","dynamic":true,"spread":false}]],"pattern":"^\\/_server-islands\\/([^/]+?)\\/$","prerender":false,"isIndex":false,"fallbackRoutes":[],"route":"/_server-islands/[name]","origin":"internal","distURL":[],"_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/_image","component":"node_modules/@astrojs/cloudflare/dist/entrypoints/image-passthrough-endpoint.js","params":[],"pathname":"/_image","pattern":"^\\/_image\\/$","segments":[[{"content":"_image","dynamic":false,"spread":false}]],"type":"endpoint","prerender":false,"fallbackRoutes":[],"distURL":[],"isIndex":false,"origin":"internal","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/403","isIndex":false,"type":"page","pattern":"^\\/403\\/$","segments":[[{"content":"403","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/403.astro","pathname":"/403","prerender":true,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/404","isIndex":false,"type":"page","pattern":"^\\/404\\/$","segments":[[{"content":"404","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/404.astro","pathname":"/404","prerender":true,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/500","isIndex":false,"type":"page","pattern":"^\\/500\\/$","segments":[[{"content":"500","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/500.astro","pathname":"/500","prerender":true,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/about-us","isIndex":false,"type":"page","pattern":"^\\/about-us\\/$","segments":[[{"content":"about-us","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/about-us.astro","pathname":"/about-us","prerender":true,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/bend-allowance-calculator","isIndex":false,"type":"page","pattern":"^\\/bend-allowance-calculator\\/$","segments":[[{"content":"bend-allowance-calculator","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/bend-allowance-calculator.astro","pathname":"/bend-allowance-calculator","prerender":true,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/blanks-per-sheet-calculator","isIndex":false,"type":"page","pattern":"^\\/blanks-per-sheet-calculator\\/$","segments":[[{"content":"blanks-per-sheet-calculator","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/blanks-per-sheet-calculator.astro","pathname":"/blanks-per-sheet-calculator","prerender":true,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/bom-cost-calculator","isIndex":false,"type":"page","pattern":"^\\/bom-cost-calculator\\/$","segments":[[{"content":"bom-cost-calculator","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/bom-cost-calculator.astro","pathname":"/bom-cost-calculator","prerender":true,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/bom-cost-calculator-part2","isIndex":false,"type":"page","pattern":"^\\/bom-cost-calculator-part2\\/$","segments":[[{"content":"bom-cost-calculator-part2","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/bom-cost-calculator-part2.astro","pathname":"/bom-cost-calculator-part2","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/bom-cost-calculator-part3","isIndex":false,"type":"page","pattern":"^\\/bom-cost-calculator-part3\\/$","segments":[[{"content":"bom-cost-calculator-part3","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/bom-cost-calculator-part3.astro","pathname":"/bom-cost-calculator-part3","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/coil-calculator","isIndex":false,"type":"page","pattern":"^\\/coil-calculator\\/$","segments":[[{"content":"coil-calculator","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/coil-calculator.astro","pathname":"/coil-calculator","prerender":true,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/coil-id-calculator","isIndex":false,"type":"page","pattern":"^\\/coil-id-calculator\\/$","segments":[[{"content":"coil-id-calculator","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/coil-id-calculator.astro","pathname":"/coil-id-calculator","prerender":true,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/coil-length-calculator","isIndex":false,"type":"page","pattern":"^\\/coil-length-calculator\\/$","segments":[[{"content":"coil-length-calculator","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/coil-length-calculator.astro","pathname":"/coil-length-calculator","prerender":true,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/coil-od-calculator","isIndex":false,"type":"page","pattern":"^\\/coil-od-calculator\\/$","segments":[[{"content":"coil-od-calculator","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/coil-od-calculator.astro","pathname":"/coil-od-calculator","prerender":true,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/coil-thickness-calculator","isIndex":false,"type":"page","pattern":"^\\/coil-thickness-calculator\\/$","segments":[[{"content":"coil-thickness-calculator","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/coil-thickness-calculator.astro","pathname":"/coil-thickness-calculator","prerender":true,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/coil-weight-calculator","isIndex":false,"type":"page","pattern":"^\\/coil-weight-calculator\\/$","segments":[[{"content":"coil-weight-calculator","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/coil-weight-calculator.astro","pathname":"/coil-weight-calculator","prerender":true,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/coil-width-calculator","isIndex":false,"type":"page","pattern":"^\\/coil-width-calculator\\/$","segments":[[{"content":"coil-width-calculator","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/coil-width-calculator.astro","pathname":"/coil-width-calculator","prerender":true,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/contact-us","isIndex":false,"type":"page","pattern":"^\\/contact-us\\/$","segments":[[{"content":"contact-us","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/contact-us.astro","pathname":"/contact-us","prerender":true,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/cycle-time-calculator","isIndex":false,"type":"page","pattern":"^\\/cycle-time-calculator\\/$","segments":[[{"content":"cycle-time-calculator","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/cycle-time-calculator.astro","pathname":"/cycle-time-calculator","prerender":true,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/die-clearance-calculator","isIndex":false,"type":"page","pattern":"^\\/die-clearance-calculator\\/$","segments":[[{"content":"die-clearance-calculator","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/die-clearance-calculator.astro","pathname":"/die-clearance-calculator","prerender":true,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/flat-pattern-calculator","isIndex":false,"type":"page","pattern":"^\\/flat-pattern-calculator\\/$","segments":[[{"content":"flat-pattern-calculator","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/flat-pattern-calculator.astro","pathname":"/flat-pattern-calculator","prerender":true,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/maintenance","isIndex":false,"type":"page","pattern":"^\\/maintenance\\/$","segments":[[{"content":"maintenance","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/maintenance.astro","pathname":"/maintenance","prerender":true,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/material-cost-calculator","isIndex":false,"type":"page","pattern":"^\\/material-cost-calculator\\/$","segments":[[{"content":"material-cost-calculator","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/material-cost-calculator.astro","pathname":"/material-cost-calculator","prerender":true,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/press-tonnage-calculator","isIndex":false,"type":"page","pattern":"^\\/press-tonnage-calculator\\/$","segments":[[{"content":"press-tonnage-calculator","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/press-tonnage-calculator.astro","pathname":"/press-tonnage-calculator","prerender":true,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/privacy-policy","isIndex":false,"type":"page","pattern":"^\\/privacy-policy\\/$","segments":[[{"content":"privacy-policy","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/privacy-policy.astro","pathname":"/privacy-policy","prerender":true,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/rfq-tracker","isIndex":false,"type":"page","pattern":"^\\/rfq-tracker\\/$","segments":[[{"content":"rfq-tracker","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/rfq-tracker.astro","pathname":"/rfq-tracker","prerender":true,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/sheet-metal-calculator","isIndex":false,"type":"page","pattern":"^\\/sheet-metal-calculator\\/$","segments":[[{"content":"sheet-metal-calculator","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/sheet-metal-calculator.astro","pathname":"/sheet-metal-calculator","prerender":true,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/springback-calculator","isIndex":false,"type":"page","pattern":"^\\/springback-calculator\\/$","segments":[[{"content":"springback-calculator","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/springback-calculator.astro","pathname":"/springback-calculator","prerender":true,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/steel-weight-calculator","isIndex":false,"type":"page","pattern":"^\\/steel-weight-calculator\\/$","segments":[[{"content":"steel-weight-calculator","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/steel-weight-calculator.astro","pathname":"/steel-weight-calculator","prerender":true,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/terms-and-conditions","isIndex":false,"type":"page","pattern":"^\\/terms-and-conditions\\/$","segments":[[{"content":"terms-and-conditions","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/terms-and-conditions.astro","pathname":"/terms-and-conditions","prerender":true,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"},{"type":"inline","content":"#sidebar[data-astro-cid-tbc4dkbt]{width:240px;transition:width .25s cubic-bezier(.4,0,.2,1);overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed{width:64px}#workspace-switcher-menu[data-astro-cid-tbc4dkbt]{position:fixed}.main-expanded[data-astro-cid-tbc4dkbt]{margin-left:240px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:64px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}@media (width<=1023px){.main-expanded[data-astro-cid-tbc4dkbt],.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:0}}.sb-nav-item[data-astro-cid-tbc4dkbt]{height:40px;padding:0 6px}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]{justify-content:center;padding:0}.sb-label[data-astro-cid-tbc4dkbt]{white-space:nowrap;transition:opacity .2s,width .2s}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-label[data-astro-cid-tbc4dkbt]{opacity:0;pointer-events:none;width:0;position:absolute;overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expanded[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]{display:flex!important}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapsed[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:none}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:block}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:none}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:block}.sb-tooltip[data-astro-cid-tbc4dkbt]{background:var(--color-surface-elevated,#1e1e2e);border:1px solid var(--color-border,#333);white-space:nowrap;z-index:100;pointer-events:none;border-radius:8px;margin-left:12px;padding:6px 12px;font-size:12px;font-weight:500;display:none;position:absolute;top:50%;left:100%;transform:translateY(-50%);box-shadow:0 4px 12px #0000004d}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt],#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt]{display:block}.sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-icon[data-astro-cid-tbc4dkbt]{background:var(--color-surface-card,#ffffff0d)}.sb-nav-item[data-astro-cid-tbc4dkbt].text-primary .sb-icon[data-astro-cid-tbc4dkbt]{background:rgba(var(--color-primary-rgb,99,102,241), .1)}\n"}],"routeData":{"route":"/workspace/403","isIndex":false,"type":"page","pattern":"^\\/workspace\\/403\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"403","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/403.astro","pathname":"/workspace/403","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/access-request","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/access-request\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"access-request","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/access-request.ts","pathname":"/workspace/access-request","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"},{"type":"inline","content":"#sidebar[data-astro-cid-tbc4dkbt]{width:240px;transition:width .25s cubic-bezier(.4,0,.2,1);overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed{width:64px}#workspace-switcher-menu[data-astro-cid-tbc4dkbt]{position:fixed}.main-expanded[data-astro-cid-tbc4dkbt]{margin-left:240px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:64px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}@media (width<=1023px){.main-expanded[data-astro-cid-tbc4dkbt],.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:0}}.sb-nav-item[data-astro-cid-tbc4dkbt]{height:40px;padding:0 6px}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]{justify-content:center;padding:0}.sb-label[data-astro-cid-tbc4dkbt]{white-space:nowrap;transition:opacity .2s,width .2s}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-label[data-astro-cid-tbc4dkbt]{opacity:0;pointer-events:none;width:0;position:absolute;overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expanded[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]{display:flex!important}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapsed[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:none}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:block}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:none}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:block}.sb-tooltip[data-astro-cid-tbc4dkbt]{background:var(--color-surface-elevated,#1e1e2e);border:1px solid var(--color-border,#333);white-space:nowrap;z-index:100;pointer-events:none;border-radius:8px;margin-left:12px;padding:6px 12px;font-size:12px;font-weight:500;display:none;position:absolute;top:50%;left:100%;transform:translateY(-50%);box-shadow:0 4px 12px #0000004d}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt],#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt]{display:block}.sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-icon[data-astro-cid-tbc4dkbt]{background:var(--color-surface-card,#ffffff0d)}.sb-nav-item[data-astro-cid-tbc4dkbt].text-primary .sb-icon[data-astro-cid-tbc4dkbt]{background:rgba(var(--color-primary-rgb,99,102,241), .1)}\n"}],"routeData":{"route":"/workspace/analytics","isIndex":true,"type":"page","pattern":"^\\/workspace\\/analytics\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"analytics","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/analytics/index.astro","pathname":"/workspace/analytics","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/activity-approvals","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/activity-approvals\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"activity-approvals","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/activity-approvals.ts","pathname":"/workspace/api/activity-approvals","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/activity-communications","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/activity-communications\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"activity-communications","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/activity-communications.ts","pathname":"/workspace/api/activity-communications","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/activity-evidence","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/activity-evidence\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"activity-evidence","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/activity-evidence.ts","pathname":"/workspace/api/activity-evidence","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/activity-formats","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/activity-formats\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"activity-formats","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/activity-formats.ts","pathname":"/workspace/api/activity-formats","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/activity-planning","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/activity-planning\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"activity-planning","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/activity-planning.ts","pathname":"/workspace/api/activity-planning","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/activity-workspace","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/activity-workspace\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"activity-workspace","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/activity-workspace.ts","pathname":"/workspace/api/activity-workspace","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/analytics","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/analytics\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"analytics","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/analytics.ts","pathname":"/workspace/api/analytics","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/calendars","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/calendars\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"calendars","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/calendars.ts","pathname":"/workspace/api/calendars","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/costing","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/costing\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"costing","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/costing.ts","pathname":"/workspace/api/costing","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/customer-intelligence","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/customer-intelligence\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"customer-intelligence","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/customer-intelligence.ts","pathname":"/workspace/api/customer-intelligence","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/customer-search","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/customer-search\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"customer-search","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/customer-search.ts","pathname":"/workspace/api/customer-search","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/demo-seed","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/demo-seed\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"demo-seed","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/demo-seed.ts","pathname":"/workspace/api/demo-seed","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/documents","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/documents\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"documents","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/documents.ts","pathname":"/workspace/api/documents","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/full-seed","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/full-seed\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"full-seed","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/full-seed.ts","pathname":"/workspace/api/full-seed","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/milestone-readiness","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/milestone-readiness\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"milestone-readiness","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/milestone-readiness.ts","pathname":"/workspace/api/milestone-readiness","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/milestone-readiness-integration","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/milestone-readiness-integration\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"milestone-readiness-integration","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/milestone-readiness-integration.ts","pathname":"/workspace/api/milestone-readiness-integration","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/milestone-readiness-requirements","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/milestone-readiness-requirements\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"milestone-readiness-requirements","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/milestone-readiness-requirements.ts","pathname":"/workspace/api/milestone-readiness-requirements","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/milestone-readiness-rules","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/milestone-readiness-rules\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"milestone-readiness-rules","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/milestone-readiness-rules.ts","pathname":"/workspace/api/milestone-readiness-rules","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/my-work","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/my-work\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"my-work","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/my-work.ts","pathname":"/workspace/api/my-work","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/my-work-commercial","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/my-work-commercial\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"my-work-commercial","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/my-work-commercial.ts","pathname":"/workspace/api/my-work-commercial","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/my-work-driver","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/my-work-driver\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"my-work-driver","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/my-work-driver.ts","pathname":"/workspace/api/my-work-driver","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/my-work-management","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/my-work-management\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"my-work-management","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/my-work-management.ts","pathname":"/workspace/api/my-work-management","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/my-work-management-portfolio","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/my-work-management-portfolio\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"my-work-management-portfolio","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/my-work-management-portfolio.ts","pathname":"/workspace/api/my-work-management-portfolio","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/my-work-pending-execution","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/my-work-pending-execution\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"my-work-pending-execution","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/my-work-pending-execution.ts","pathname":"/workspace/api/my-work-pending-execution","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/my-work-portfolio","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/my-work-portfolio\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"my-work-portfolio","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/my-work-portfolio.ts","pathname":"/workspace/api/my-work-portfolio","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/my-work-reviewer","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/my-work-reviewer\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"my-work-reviewer","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/my-work-reviewer.ts","pathname":"/workspace/api/my-work-reviewer","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/notifications-dispatch","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/notifications-dispatch\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"notifications-dispatch","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/notifications-dispatch.ts","pathname":"/workspace/api/notifications-dispatch","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/project-activities","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/project-activities\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"project-activities","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/project-activities.ts","pathname":"/workspace/api/project-activities","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/project-chat","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/project-chat\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"project-chat","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/project-chat.ts","pathname":"/workspace/api/project-chat","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/project-detail","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/project-detail\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"project-detail","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/project-detail.ts","pathname":"/workspace/api/project-detail","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/project-documents","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/project-documents\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"project-documents","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/project-documents.ts","pathname":"/workspace/api/project-documents","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/project-instances","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/project-instances\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"project-instances","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/project-instances.ts","pathname":"/workspace/api/project-instances","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/project-report-export","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/project-report-export\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"project-report-export","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/project-report-export.ts","pathname":"/workspace/api/project-report-export","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/project-risk","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/project-risk\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"project-risk","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/project-risk.ts","pathname":"/workspace/api/project-risk","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/project-scheduling","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/project-scheduling\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"project-scheduling","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/project-scheduling.ts","pathname":"/workspace/api/project-scheduling","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/project-status-detail","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/project-status-detail\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"project-status-detail","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/project-status-detail.ts","pathname":"/workspace/api/project-status-detail","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/project-team","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/project-team\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"project-team","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/project-team.ts","pathname":"/workspace/api/project-team","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/project-template-mappings","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/project-template-mappings\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"project-template-mappings","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/project-template-mappings.ts","pathname":"/workspace/api/project-template-mappings","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/project-template-milestones","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/project-template-milestones\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"project-template-milestones","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/project-template-milestones.ts","pathname":"/workspace/api/project-template-milestones","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/project-template-validation","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/project-template-validation\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"project-template-validation","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/project-template-validation.ts","pathname":"/workspace/api/project-template-validation","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/project-template-versions","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/project-template-versions\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"project-template-versions","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/project-template-versions.ts","pathname":"/workspace/api/project-template-versions","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/project-templates","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/project-templates\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"project-templates","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/project-templates.ts","pathname":"/workspace/api/project-templates","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/queue","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/queue\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"queue","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/queue.ts","pathname":"/workspace/api/queue","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/reminders","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/reminders\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"reminders","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/reminders.ts","pathname":"/workspace/api/reminders","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/reports","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/reports\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"reports","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/reports.ts","pathname":"/workspace/api/reports","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/rfq-communications","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/rfq-communications\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"rfq-communications","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/rfq-communications.ts","pathname":"/workspace/api/rfq-communications","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/scheduling","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/scheduling\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"scheduling","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/scheduling.ts","pathname":"/workspace/api/scheduling","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/seed-demo-projects","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/seed-demo-projects\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"seed-demo-projects","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/seed-demo-projects.ts","pathname":"/workspace/api/seed-demo-projects","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/seed-demo-users","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/seed-demo-users\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"seed-demo-users","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/seed-demo-users.ts","pathname":"/workspace/api/seed-demo-users","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/seed-uat-demo","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/seed-uat-demo\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"seed-uat-demo","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/seed-uat-demo.ts","pathname":"/workspace/api/seed-uat-demo","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/subscription","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/subscription\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"subscription","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/subscription.ts","pathname":"/workspace/api/subscription","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/template-dependencies","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/template-dependencies\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"template-dependencies","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/template-dependencies.ts","pathname":"/workspace/api/template-dependencies","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/timeline","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/timeline\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"timeline","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/timeline.ts","pathname":"/workspace/api/timeline","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/timeplan-import","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/timeplan-import\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"timeplan-import","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/timeplan-import.ts","pathname":"/workspace/api/timeplan-import","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/upload-test","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/upload-test\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"upload-test","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/upload-test.ts","pathname":"/workspace/api/upload-test","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/api/workflow","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/api\\/workflow\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"workflow","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/api/workflow.ts","pathname":"/workspace/api/workflow","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"},{"type":"inline","content":"#sidebar[data-astro-cid-tbc4dkbt]{width:240px;transition:width .25s cubic-bezier(.4,0,.2,1);overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed{width:64px}#workspace-switcher-menu[data-astro-cid-tbc4dkbt]{position:fixed}.main-expanded[data-astro-cid-tbc4dkbt]{margin-left:240px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:64px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}@media (width<=1023px){.main-expanded[data-astro-cid-tbc4dkbt],.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:0}}.sb-nav-item[data-astro-cid-tbc4dkbt]{height:40px;padding:0 6px}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]{justify-content:center;padding:0}.sb-label[data-astro-cid-tbc4dkbt]{white-space:nowrap;transition:opacity .2s,width .2s}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-label[data-astro-cid-tbc4dkbt]{opacity:0;pointer-events:none;width:0;position:absolute;overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expanded[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]{display:flex!important}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapsed[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:none}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:block}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:none}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:block}.sb-tooltip[data-astro-cid-tbc4dkbt]{background:var(--color-surface-elevated,#1e1e2e);border:1px solid var(--color-border,#333);white-space:nowrap;z-index:100;pointer-events:none;border-radius:8px;margin-left:12px;padding:6px 12px;font-size:12px;font-weight:500;display:none;position:absolute;top:50%;left:100%;transform:translateY(-50%);box-shadow:0 4px 12px #0000004d}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt],#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt]{display:block}.sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-icon[data-astro-cid-tbc4dkbt]{background:var(--color-surface-card,#ffffff0d)}.sb-nav-item[data-astro-cid-tbc4dkbt].text-primary .sb-icon[data-astro-cid-tbc4dkbt]{background:rgba(var(--color-primary-rgb,99,102,241), .1)}\n"}],"routeData":{"route":"/workspace/approvals","isIndex":true,"type":"page","pattern":"^\\/workspace\\/approvals\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"approvals","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/approvals/index.astro","pathname":"/workspace/approvals","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/auth/callback","isIndex":false,"type":"page","pattern":"^\\/workspace\\/auth\\/callback\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"auth","dynamic":false,"spread":false}],[{"content":"callback","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/auth/callback.astro","pathname":"/workspace/auth/callback","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/auth/google","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/auth\\/google\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"auth","dynamic":false,"spread":false}],[{"content":"google","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/auth/google.ts","pathname":"/workspace/auth/google","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/calculations/api/save","isIndex":false,"type":"page","pattern":"^\\/workspace\\/calculations\\/api\\/save\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"calculations","dynamic":false,"spread":false}],[{"content":"api","dynamic":false,"spread":false}],[{"content":"save","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/calculations/api/save.astro","pathname":"/workspace/calculations/api/save","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"},{"type":"inline","content":"#sidebar[data-astro-cid-tbc4dkbt]{width:240px;transition:width .25s cubic-bezier(.4,0,.2,1);overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed{width:64px}#workspace-switcher-menu[data-astro-cid-tbc4dkbt]{position:fixed}.main-expanded[data-astro-cid-tbc4dkbt]{margin-left:240px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:64px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}@media (width<=1023px){.main-expanded[data-astro-cid-tbc4dkbt],.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:0}}.sb-nav-item[data-astro-cid-tbc4dkbt]{height:40px;padding:0 6px}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]{justify-content:center;padding:0}.sb-label[data-astro-cid-tbc4dkbt]{white-space:nowrap;transition:opacity .2s,width .2s}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-label[data-astro-cid-tbc4dkbt]{opacity:0;pointer-events:none;width:0;position:absolute;overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expanded[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]{display:flex!important}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapsed[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:none}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:block}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:none}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:block}.sb-tooltip[data-astro-cid-tbc4dkbt]{background:var(--color-surface-elevated,#1e1e2e);border:1px solid var(--color-border,#333);white-space:nowrap;z-index:100;pointer-events:none;border-radius:8px;margin-left:12px;padding:6px 12px;font-size:12px;font-weight:500;display:none;position:absolute;top:50%;left:100%;transform:translateY(-50%);box-shadow:0 4px 12px #0000004d}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt],#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt]{display:block}.sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-icon[data-astro-cid-tbc4dkbt]{background:var(--color-surface-card,#ffffff0d)}.sb-nav-item[data-astro-cid-tbc4dkbt].text-primary .sb-icon[data-astro-cid-tbc4dkbt]{background:rgba(var(--color-primary-rgb,99,102,241), .1)}\n"}],"routeData":{"route":"/workspace/calculations/[id]","isIndex":true,"type":"page","pattern":"^\\/workspace\\/calculations\\/([^/]+?)\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"calculations","dynamic":false,"spread":false}],[{"content":"id","dynamic":true,"spread":false}]],"params":["id"],"component":"src/pages/workspace/calculations/[id]/index.astro","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"},{"type":"inline","content":"#sidebar[data-astro-cid-tbc4dkbt]{width:240px;transition:width .25s cubic-bezier(.4,0,.2,1);overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed{width:64px}#workspace-switcher-menu[data-astro-cid-tbc4dkbt]{position:fixed}.main-expanded[data-astro-cid-tbc4dkbt]{margin-left:240px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:64px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}@media (width<=1023px){.main-expanded[data-astro-cid-tbc4dkbt],.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:0}}.sb-nav-item[data-astro-cid-tbc4dkbt]{height:40px;padding:0 6px}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]{justify-content:center;padding:0}.sb-label[data-astro-cid-tbc4dkbt]{white-space:nowrap;transition:opacity .2s,width .2s}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-label[data-astro-cid-tbc4dkbt]{opacity:0;pointer-events:none;width:0;position:absolute;overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expanded[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]{display:flex!important}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapsed[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:none}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:block}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:none}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:block}.sb-tooltip[data-astro-cid-tbc4dkbt]{background:var(--color-surface-elevated,#1e1e2e);border:1px solid var(--color-border,#333);white-space:nowrap;z-index:100;pointer-events:none;border-radius:8px;margin-left:12px;padding:6px 12px;font-size:12px;font-weight:500;display:none;position:absolute;top:50%;left:100%;transform:translateY(-50%);box-shadow:0 4px 12px #0000004d}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt],#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt]{display:block}.sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-icon[data-astro-cid-tbc4dkbt]{background:var(--color-surface-card,#ffffff0d)}.sb-nav-item[data-astro-cid-tbc4dkbt].text-primary .sb-icon[data-astro-cid-tbc4dkbt]{background:rgba(var(--color-primary-rgb,99,102,241), .1)}\n"}],"routeData":{"route":"/workspace/calculations","isIndex":true,"type":"page","pattern":"^\\/workspace\\/calculations\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"calculations","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/calculations/index.astro","pathname":"/workspace/calculations","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"},{"type":"inline","content":"#sidebar[data-astro-cid-tbc4dkbt]{width:240px;transition:width .25s cubic-bezier(.4,0,.2,1);overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed{width:64px}#workspace-switcher-menu[data-astro-cid-tbc4dkbt]{position:fixed}.main-expanded[data-astro-cid-tbc4dkbt]{margin-left:240px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:64px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}@media (width<=1023px){.main-expanded[data-astro-cid-tbc4dkbt],.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:0}}.sb-nav-item[data-astro-cid-tbc4dkbt]{height:40px;padding:0 6px}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]{justify-content:center;padding:0}.sb-label[data-astro-cid-tbc4dkbt]{white-space:nowrap;transition:opacity .2s,width .2s}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-label[data-astro-cid-tbc4dkbt]{opacity:0;pointer-events:none;width:0;position:absolute;overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expanded[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]{display:flex!important}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapsed[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:none}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:block}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:none}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:block}.sb-tooltip[data-astro-cid-tbc4dkbt]{background:var(--color-surface-elevated,#1e1e2e);border:1px solid var(--color-border,#333);white-space:nowrap;z-index:100;pointer-events:none;border-radius:8px;margin-left:12px;padding:6px 12px;font-size:12px;font-weight:500;display:none;position:absolute;top:50%;left:100%;transform:translateY(-50%);box-shadow:0 4px 12px #0000004d}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt],#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt]{display:block}.sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-icon[data-astro-cid-tbc4dkbt]{background:var(--color-surface-card,#ffffff0d)}.sb-nav-item[data-astro-cid-tbc4dkbt].text-primary .sb-icon[data-astro-cid-tbc4dkbt]{background:rgba(var(--color-primary-rgb,99,102,241), .1)}\n@media (width>=1024px){.compare-grid[data-astro-cid-gpkpguqm][data-cols=\"2\"]{grid-template-columns:repeat(2,1fr)!important}.compare-grid[data-astro-cid-gpkpguqm][data-cols=\"3\"]{grid-template-columns:repeat(3,1fr)!important}.compare-grid[data-astro-cid-gpkpguqm][data-cols=\"4\"]{grid-template-columns:repeat(4,1fr)!important}.compare-grid[data-astro-cid-gpkpguqm][data-cols=\"5\"]{grid-template-columns:repeat(5,1fr)!important}}\n"}],"routeData":{"route":"/workspace/customers/compare","isIndex":false,"type":"page","pattern":"^\\/workspace\\/customers\\/compare\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"customers","dynamic":false,"spread":false}],[{"content":"compare","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/customers/compare.astro","pathname":"/workspace/customers/compare","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"},{"type":"inline","content":"#sidebar[data-astro-cid-tbc4dkbt]{width:240px;transition:width .25s cubic-bezier(.4,0,.2,1);overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed{width:64px}#workspace-switcher-menu[data-astro-cid-tbc4dkbt]{position:fixed}.main-expanded[data-astro-cid-tbc4dkbt]{margin-left:240px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:64px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}@media (width<=1023px){.main-expanded[data-astro-cid-tbc4dkbt],.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:0}}.sb-nav-item[data-astro-cid-tbc4dkbt]{height:40px;padding:0 6px}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]{justify-content:center;padding:0}.sb-label[data-astro-cid-tbc4dkbt]{white-space:nowrap;transition:opacity .2s,width .2s}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-label[data-astro-cid-tbc4dkbt]{opacity:0;pointer-events:none;width:0;position:absolute;overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expanded[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]{display:flex!important}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapsed[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:none}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:block}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:none}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:block}.sb-tooltip[data-astro-cid-tbc4dkbt]{background:var(--color-surface-elevated,#1e1e2e);border:1px solid var(--color-border,#333);white-space:nowrap;z-index:100;pointer-events:none;border-radius:8px;margin-left:12px;padding:6px 12px;font-size:12px;font-weight:500;display:none;position:absolute;top:50%;left:100%;transform:translateY(-50%);box-shadow:0 4px 12px #0000004d}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt],#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt]{display:block}.sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-icon[data-astro-cid-tbc4dkbt]{background:var(--color-surface-card,#ffffff0d)}.sb-nav-item[data-astro-cid-tbc4dkbt].text-primary .sb-icon[data-astro-cid-tbc4dkbt]{background:rgba(var(--color-primary-rgb,99,102,241), .1)}\n"}],"routeData":{"route":"/workspace/customers/intelligence","isIndex":false,"type":"page","pattern":"^\\/workspace\\/customers\\/intelligence\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"customers","dynamic":false,"spread":false}],[{"content":"intelligence","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/customers/intelligence.astro","pathname":"/workspace/customers/intelligence","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"},{"type":"inline","content":"#sidebar[data-astro-cid-tbc4dkbt]{width:240px;transition:width .25s cubic-bezier(.4,0,.2,1);overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed{width:64px}#workspace-switcher-menu[data-astro-cid-tbc4dkbt]{position:fixed}.main-expanded[data-astro-cid-tbc4dkbt]{margin-left:240px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:64px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}@media (width<=1023px){.main-expanded[data-astro-cid-tbc4dkbt],.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:0}}.sb-nav-item[data-astro-cid-tbc4dkbt]{height:40px;padding:0 6px}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]{justify-content:center;padding:0}.sb-label[data-astro-cid-tbc4dkbt]{white-space:nowrap;transition:opacity .2s,width .2s}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-label[data-astro-cid-tbc4dkbt]{opacity:0;pointer-events:none;width:0;position:absolute;overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expanded[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]{display:flex!important}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapsed[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:none}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:block}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:none}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:block}.sb-tooltip[data-astro-cid-tbc4dkbt]{background:var(--color-surface-elevated,#1e1e2e);border:1px solid var(--color-border,#333);white-space:nowrap;z-index:100;pointer-events:none;border-radius:8px;margin-left:12px;padding:6px 12px;font-size:12px;font-weight:500;display:none;position:absolute;top:50%;left:100%;transform:translateY(-50%);box-shadow:0 4px 12px #0000004d}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt],#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt]{display:block}.sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-icon[data-astro-cid-tbc4dkbt]{background:var(--color-surface-card,#ffffff0d)}.sb-nav-item[data-astro-cid-tbc4dkbt].text-primary .sb-icon[data-astro-cid-tbc4dkbt]{background:rgba(var(--color-primary-rgb,99,102,241), .1)}\n"}],"routeData":{"route":"/workspace/customers/[id]","isIndex":true,"type":"page","pattern":"^\\/workspace\\/customers\\/([^/]+?)\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"customers","dynamic":false,"spread":false}],[{"content":"id","dynamic":true,"spread":false}]],"params":["id"],"component":"src/pages/workspace/customers/[id]/index.astro","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"},{"type":"inline","content":"#sidebar[data-astro-cid-tbc4dkbt]{width:240px;transition:width .25s cubic-bezier(.4,0,.2,1);overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed{width:64px}#workspace-switcher-menu[data-astro-cid-tbc4dkbt]{position:fixed}.main-expanded[data-astro-cid-tbc4dkbt]{margin-left:240px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:64px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}@media (width<=1023px){.main-expanded[data-astro-cid-tbc4dkbt],.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:0}}.sb-nav-item[data-astro-cid-tbc4dkbt]{height:40px;padding:0 6px}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]{justify-content:center;padding:0}.sb-label[data-astro-cid-tbc4dkbt]{white-space:nowrap;transition:opacity .2s,width .2s}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-label[data-astro-cid-tbc4dkbt]{opacity:0;pointer-events:none;width:0;position:absolute;overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expanded[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]{display:flex!important}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapsed[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:none}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:block}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:none}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:block}.sb-tooltip[data-astro-cid-tbc4dkbt]{background:var(--color-surface-elevated,#1e1e2e);border:1px solid var(--color-border,#333);white-space:nowrap;z-index:100;pointer-events:none;border-radius:8px;margin-left:12px;padding:6px 12px;font-size:12px;font-weight:500;display:none;position:absolute;top:50%;left:100%;transform:translateY(-50%);box-shadow:0 4px 12px #0000004d}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt],#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt]{display:block}.sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-icon[data-astro-cid-tbc4dkbt]{background:var(--color-surface-card,#ffffff0d)}.sb-nav-item[data-astro-cid-tbc4dkbt].text-primary .sb-icon[data-astro-cid-tbc4dkbt]{background:rgba(var(--color-primary-rgb,99,102,241), .1)}\n"}],"routeData":{"route":"/workspace/customers","isIndex":true,"type":"page","pattern":"^\\/workspace\\/customers\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"customers","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/customers/index.astro","pathname":"/workspace/customers","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"},{"type":"inline","content":"@font-face{font-family:Inter Variable;font-style:normal;font-display:swap;font-weight:100 900;src:url(/fonts/inter-latin-wght-normal.woff2)format(\"woff2\")}body{font-family:Inter Variable,system-ui,sans-serif}.scene[data-astro-cid-djksbqo7]{opacity:0;pointer-events:none;transition:opacity .7s,transform .7s;position:absolute;inset:0;overflow-y:auto;transform:scale(.97)}.scene[data-astro-cid-djksbqo7].active{opacity:1;pointer-events:auto;transform:scale(1)}.scene[data-astro-cid-djksbqo7].zoom-in{animation:6s ease-in-out forwards zoomIn}@keyframes zoomIn{0%{transform:scale(1)}to{transform:scale(1.02)}}.metric-animate[data-astro-cid-djksbqo7]{animation:1s ease-out forwards countUp}@keyframes countUp{0%{opacity:0;transform:translateY(10px)}to{opacity:1;transform:translateY(0)}}.stagger-1[data-astro-cid-djksbqo7]{animation-delay:.1s}.stagger-2[data-astro-cid-djksbqo7]{animation-delay:.2s}.stagger-3[data-astro-cid-djksbqo7]{animation-delay:.3s}.stagger-4[data-astro-cid-djksbqo7]{animation-delay:.4s}.stagger-5[data-astro-cid-djksbqo7]{animation-delay:.5s}.stagger-6[data-astro-cid-djksbqo7]{animation-delay:.6s}.stagger-7[data-astro-cid-djksbqo7]{animation-delay:.7s}.stagger-8[data-astro-cid-djksbqo7]{animation-delay:.8s}.highlight-pulse[data-astro-cid-djksbqo7]{animation:2s ease-in-out infinite pulse}@keyframes pulse{0%,to{box-shadow:0 0 #6366f14d}50%{box-shadow:0 0 0 8px #6366f100}}.progress-bar[data-astro-cid-djksbqo7]{transition:width .3s linear}.slide-up[data-astro-cid-djksbqo7]{opacity:0;animation:.5s ease-out forwards slideUp;transform:translateY(20px)}@keyframes slideUp{to{opacity:1;transform:translateY(0)}}#tour-container[data-astro-cid-djksbqo7]{min-height:100vh;position:relative}.controls[data-astro-cid-djksbqo7]{z-index:100;position:fixed;bottom:24px;left:50%;transform:translate(-50%)}\n"}],"routeData":{"route":"/workspace/demo-tour","isIndex":false,"type":"page","pattern":"^\\/workspace\\/demo-tour\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"demo-tour","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/demo-tour.astro","pathname":"/workspace/demo-tour","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"},{"type":"inline","content":"#sidebar[data-astro-cid-tbc4dkbt]{width:240px;transition:width .25s cubic-bezier(.4,0,.2,1);overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed{width:64px}#workspace-switcher-menu[data-astro-cid-tbc4dkbt]{position:fixed}.main-expanded[data-astro-cid-tbc4dkbt]{margin-left:240px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:64px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}@media (width<=1023px){.main-expanded[data-astro-cid-tbc4dkbt],.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:0}}.sb-nav-item[data-astro-cid-tbc4dkbt]{height:40px;padding:0 6px}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]{justify-content:center;padding:0}.sb-label[data-astro-cid-tbc4dkbt]{white-space:nowrap;transition:opacity .2s,width .2s}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-label[data-astro-cid-tbc4dkbt]{opacity:0;pointer-events:none;width:0;position:absolute;overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expanded[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]{display:flex!important}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapsed[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:none}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:block}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:none}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:block}.sb-tooltip[data-astro-cid-tbc4dkbt]{background:var(--color-surface-elevated,#1e1e2e);border:1px solid var(--color-border,#333);white-space:nowrap;z-index:100;pointer-events:none;border-radius:8px;margin-left:12px;padding:6px 12px;font-size:12px;font-weight:500;display:none;position:absolute;top:50%;left:100%;transform:translateY(-50%);box-shadow:0 4px 12px #0000004d}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt],#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt]{display:block}.sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-icon[data-astro-cid-tbc4dkbt]{background:var(--color-surface-card,#ffffff0d)}.sb-nav-item[data-astro-cid-tbc4dkbt].text-primary .sb-icon[data-astro-cid-tbc4dkbt]{background:rgba(var(--color-primary-rgb,99,102,241), .1)}\n"}],"routeData":{"route":"/workspace/documents","isIndex":true,"type":"page","pattern":"^\\/workspace\\/documents\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"documents","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/documents/index.astro","pathname":"/workspace/documents","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"}],"routeData":{"route":"/workspace/forgot-password","isIndex":true,"type":"page","pattern":"^\\/workspace\\/forgot-password\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"forgot-password","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/forgot-password/index.astro","pathname":"/workspace/forgot-password","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/invitations","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/invitations\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"invitations","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/invitations.ts","pathname":"/workspace/invitations","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"inline","content":"body{color:#e4e4e7;background:#0f1117;justify-content:center;align-items:center;min-height:100vh;margin:0;padding:1rem;font-family:system-ui,sans-serif;display:flex}.card[data-astro-cid-psblponf]{background:#1a1d27;border:1px solid #2d2f3a;border-radius:12px;width:100%;max-width:420px;padding:2rem}h1[data-astro-cid-psblponf]{margin:0 0 .25rem;font-size:1.25rem}.sub[data-astro-cid-psblponf]{color:#a1a1aa;margin:0 0 1.5rem;font-size:.875rem}.field[data-astro-cid-psblponf]{margin-bottom:1rem}label[data-astro-cid-psblponf]{margin-bottom:.375rem;font-size:.8125rem;font-weight:500;display:block}input[data-astro-cid-psblponf],select[data-astro-cid-psblponf]{color:#e4e4e7;box-sizing:border-box;background:#0f1117;border:1px solid #2d2f3a;border-radius:8px;width:100%;padding:.625rem .75rem;font-size:.875rem}input[data-astro-cid-psblponf]:focus{border-color:#6366f1;outline:none}button[data-astro-cid-psblponf][type=submit]{color:#fff;cursor:pointer;background:#6366f1;border:none;border-radius:8px;width:100%;margin-top:.5rem;padding:.75rem;font-size:.875rem;font-weight:600}button[data-astro-cid-psblponf][type=submit]:hover{background:#5558e6}.error[data-astro-cid-psblponf]{color:#fca5a5;background:#991b1b20;border:1px solid #991b1b50;border-radius:8px;margin-bottom:1rem;padding:.75rem;font-size:.8125rem}.success[data-astro-cid-psblponf]{color:#86efac;background:#16a34a20;border:1px solid #16a34a50;border-radius:8px;margin-bottom:1rem;padding:.75rem;font-size:.8125rem}.info[data-astro-cid-psblponf]{color:#6366f1;font-weight:500}.hint[data-astro-cid-psblponf]{color:#71717a;margin-top:.25rem;font-size:.75rem}a[data-astro-cid-psblponf]{color:#6366f1;font-size:.8125rem;text-decoration:none}a[data-astro-cid-psblponf]:hover{text-decoration:underline}.tabs[data-astro-cid-psblponf]{border-bottom:1px solid #2d2f3a;margin-bottom:1.5rem;display:flex}.tab[data-astro-cid-psblponf]{cursor:pointer;color:#a1a1aa;border-bottom:2px solid #0000;padding:.5rem 1rem;font-size:.8125rem}.tab[data-astro-cid-psblponf].active{color:#6366f1;border-color:#6366f1;font-weight:500}.panel[data-astro-cid-psblponf]{display:none}.panel[data-astro-cid-psblponf].active{display:block}\n"}],"routeData":{"route":"/workspace/invite/accept","isIndex":true,"type":"page","pattern":"^\\/workspace\\/invite\\/accept\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"invite","dynamic":false,"spread":false}],[{"content":"accept","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/invite/accept/index.astro","pathname":"/workspace/invite/accept","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"},{"type":"inline","content":"#sidebar[data-astro-cid-tbc4dkbt]{width:240px;transition:width .25s cubic-bezier(.4,0,.2,1);overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed{width:64px}#workspace-switcher-menu[data-astro-cid-tbc4dkbt]{position:fixed}.main-expanded[data-astro-cid-tbc4dkbt]{margin-left:240px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:64px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}@media (width<=1023px){.main-expanded[data-astro-cid-tbc4dkbt],.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:0}}.sb-nav-item[data-astro-cid-tbc4dkbt]{height:40px;padding:0 6px}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]{justify-content:center;padding:0}.sb-label[data-astro-cid-tbc4dkbt]{white-space:nowrap;transition:opacity .2s,width .2s}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-label[data-astro-cid-tbc4dkbt]{opacity:0;pointer-events:none;width:0;position:absolute;overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expanded[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]{display:flex!important}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapsed[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:none}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:block}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:none}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:block}.sb-tooltip[data-astro-cid-tbc4dkbt]{background:var(--color-surface-elevated,#1e1e2e);border:1px solid var(--color-border,#333);white-space:nowrap;z-index:100;pointer-events:none;border-radius:8px;margin-left:12px;padding:6px 12px;font-size:12px;font-weight:500;display:none;position:absolute;top:50%;left:100%;transform:translateY(-50%);box-shadow:0 4px 12px #0000004d}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt],#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt]{display:block}.sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-icon[data-astro-cid-tbc4dkbt]{background:var(--color-surface-card,#ffffff0d)}.sb-nav-item[data-astro-cid-tbc4dkbt].text-primary .sb-icon[data-astro-cid-tbc4dkbt]{background:rgba(var(--color-primary-rgb,99,102,241), .1)}\n"}],"routeData":{"route":"/workspace/join","isIndex":false,"type":"page","pattern":"^\\/workspace\\/join\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"join","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/join.astro","pathname":"/workspace/join","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"}],"routeData":{"route":"/workspace/login","isIndex":true,"type":"page","pattern":"^\\/workspace\\/login\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"login","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/login/index.astro","pathname":"/workspace/login","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/logout","isIndex":true,"type":"page","pattern":"^\\/workspace\\/logout\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"logout","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/logout/index.astro","pathname":"/workspace/logout","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"},{"type":"inline","content":"#sidebar[data-astro-cid-tbc4dkbt]{width:240px;transition:width .25s cubic-bezier(.4,0,.2,1);overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed{width:64px}#workspace-switcher-menu[data-astro-cid-tbc4dkbt]{position:fixed}.main-expanded[data-astro-cid-tbc4dkbt]{margin-left:240px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:64px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}@media (width<=1023px){.main-expanded[data-astro-cid-tbc4dkbt],.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:0}}.sb-nav-item[data-astro-cid-tbc4dkbt]{height:40px;padding:0 6px}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]{justify-content:center;padding:0}.sb-label[data-astro-cid-tbc4dkbt]{white-space:nowrap;transition:opacity .2s,width .2s}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-label[data-astro-cid-tbc4dkbt]{opacity:0;pointer-events:none;width:0;position:absolute;overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expanded[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]{display:flex!important}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapsed[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:none}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:block}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:none}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:block}.sb-tooltip[data-astro-cid-tbc4dkbt]{background:var(--color-surface-elevated,#1e1e2e);border:1px solid var(--color-border,#333);white-space:nowrap;z-index:100;pointer-events:none;border-radius:8px;margin-left:12px;padding:6px 12px;font-size:12px;font-weight:500;display:none;position:absolute;top:50%;left:100%;transform:translateY(-50%);box-shadow:0 4px 12px #0000004d}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt],#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt]{display:block}.sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-icon[data-astro-cid-tbc4dkbt]{background:var(--color-surface-card,#ffffff0d)}.sb-nav-item[data-astro-cid-tbc4dkbt].text-primary .sb-icon[data-astro-cid-tbc4dkbt]{background:rgba(var(--color-primary-rgb,99,102,241), .1)}\n"}],"routeData":{"route":"/workspace/my-work","isIndex":true,"type":"page","pattern":"^\\/workspace\\/my-work\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"my-work","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/my-work/index.astro","pathname":"/workspace/my-work","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/notifications","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/notifications\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"notifications","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/notifications.ts","pathname":"/workspace/notifications","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/onboarding/skip","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/onboarding\\/skip\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"onboarding","dynamic":false,"spread":false}],[{"content":"skip","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/onboarding/skip.ts","pathname":"/workspace/onboarding/skip","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"},{"type":"inline","content":".process-tag[data-astro-cid-73usircz]{border:1px solid var(--border,#2d2f3a);cursor:pointer;-webkit-user-select:none;user-select:none;border-radius:9999px;align-items:center;padding:.5rem .875rem;font-size:.8125rem;transition:all .15s;display:inline-flex}.process-tag[data-astro-cid-73usircz]:hover{color:#6366f1;border-color:#6366f1}.process-tag[data-astro-cid-73usircz].selected{color:#fff;background:#6366f1;border-color:#6366f1}.step[data-astro-cid-73usircz]{display:none}.step[data-astro-cid-73usircz].active{display:block}.progress-dot[data-astro-cid-73usircz]{background:#2d2f3a;border-radius:50%;width:8px;height:8px;transition:background .2s}.progress-dot[data-astro-cid-73usircz].done{background:#6366f1}\n"}],"routeData":{"route":"/workspace/onboarding","isIndex":true,"type":"page","pattern":"^\\/workspace\\/onboarding\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"onboarding","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/onboarding/index.astro","pathname":"/workspace/onboarding","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"},{"type":"inline","content":"#sidebar[data-astro-cid-tbc4dkbt]{width:240px;transition:width .25s cubic-bezier(.4,0,.2,1);overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed{width:64px}#workspace-switcher-menu[data-astro-cid-tbc4dkbt]{position:fixed}.main-expanded[data-astro-cid-tbc4dkbt]{margin-left:240px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:64px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}@media (width<=1023px){.main-expanded[data-astro-cid-tbc4dkbt],.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:0}}.sb-nav-item[data-astro-cid-tbc4dkbt]{height:40px;padding:0 6px}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]{justify-content:center;padding:0}.sb-label[data-astro-cid-tbc4dkbt]{white-space:nowrap;transition:opacity .2s,width .2s}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-label[data-astro-cid-tbc4dkbt]{opacity:0;pointer-events:none;width:0;position:absolute;overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expanded[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]{display:flex!important}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapsed[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:none}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:block}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:none}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:block}.sb-tooltip[data-astro-cid-tbc4dkbt]{background:var(--color-surface-elevated,#1e1e2e);border:1px solid var(--color-border,#333);white-space:nowrap;z-index:100;pointer-events:none;border-radius:8px;margin-left:12px;padding:6px 12px;font-size:12px;font-weight:500;display:none;position:absolute;top:50%;left:100%;transform:translateY(-50%);box-shadow:0 4px 12px #0000004d}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt],#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt]{display:block}.sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-icon[data-astro-cid-tbc4dkbt]{background:var(--color-surface-card,#ffffff0d)}.sb-nav-item[data-astro-cid-tbc4dkbt].text-primary .sb-icon[data-astro-cid-tbc4dkbt]{background:rgba(var(--color-primary-rgb,99,102,241), .1)}\n"}],"routeData":{"route":"/workspace/projects/new","isIndex":false,"type":"page","pattern":"^\\/workspace\\/projects\\/new\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"projects","dynamic":false,"spread":false}],[{"content":"new","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/projects/new.astro","pathname":"/workspace/projects/new","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"},{"type":"inline","content":"#sidebar[data-astro-cid-tbc4dkbt]{width:240px;transition:width .25s cubic-bezier(.4,0,.2,1);overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed{width:64px}#workspace-switcher-menu[data-astro-cid-tbc4dkbt]{position:fixed}.main-expanded[data-astro-cid-tbc4dkbt]{margin-left:240px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:64px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}@media (width<=1023px){.main-expanded[data-astro-cid-tbc4dkbt],.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:0}}.sb-nav-item[data-astro-cid-tbc4dkbt]{height:40px;padding:0 6px}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]{justify-content:center;padding:0}.sb-label[data-astro-cid-tbc4dkbt]{white-space:nowrap;transition:opacity .2s,width .2s}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-label[data-astro-cid-tbc4dkbt]{opacity:0;pointer-events:none;width:0;position:absolute;overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expanded[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]{display:flex!important}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapsed[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:none}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:block}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:none}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:block}.sb-tooltip[data-astro-cid-tbc4dkbt]{background:var(--color-surface-elevated,#1e1e2e);border:1px solid var(--color-border,#333);white-space:nowrap;z-index:100;pointer-events:none;border-radius:8px;margin-left:12px;padding:6px 12px;font-size:12px;font-weight:500;display:none;position:absolute;top:50%;left:100%;transform:translateY(-50%);box-shadow:0 4px 12px #0000004d}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt],#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt]{display:block}.sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-icon[data-astro-cid-tbc4dkbt]{background:var(--color-surface-card,#ffffff0d)}.sb-nav-item[data-astro-cid-tbc4dkbt].text-primary .sb-icon[data-astro-cid-tbc4dkbt]{background:rgba(var(--color-primary-rgb,99,102,241), .1)}\n"}],"routeData":{"route":"/workspace/projects/[id]/activities/[activityId]","isIndex":true,"type":"page","pattern":"^\\/workspace\\/projects\\/([^/]+?)\\/activities\\/([^/]+?)\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"projects","dynamic":false,"spread":false}],[{"content":"id","dynamic":true,"spread":false}],[{"content":"activities","dynamic":false,"spread":false}],[{"content":"activityId","dynamic":true,"spread":false}]],"params":["id","activityId"],"component":"src/pages/workspace/projects/[id]/activities/[activityId]/index.astro","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"},{"type":"inline","content":"#sidebar[data-astro-cid-tbc4dkbt]{width:240px;transition:width .25s cubic-bezier(.4,0,.2,1);overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed{width:64px}#workspace-switcher-menu[data-astro-cid-tbc4dkbt]{position:fixed}.main-expanded[data-astro-cid-tbc4dkbt]{margin-left:240px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:64px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}@media (width<=1023px){.main-expanded[data-astro-cid-tbc4dkbt],.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:0}}.sb-nav-item[data-astro-cid-tbc4dkbt]{height:40px;padding:0 6px}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]{justify-content:center;padding:0}.sb-label[data-astro-cid-tbc4dkbt]{white-space:nowrap;transition:opacity .2s,width .2s}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-label[data-astro-cid-tbc4dkbt]{opacity:0;pointer-events:none;width:0;position:absolute;overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expanded[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]{display:flex!important}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapsed[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:none}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:block}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:none}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:block}.sb-tooltip[data-astro-cid-tbc4dkbt]{background:var(--color-surface-elevated,#1e1e2e);border:1px solid var(--color-border,#333);white-space:nowrap;z-index:100;pointer-events:none;border-radius:8px;margin-left:12px;padding:6px 12px;font-size:12px;font-weight:500;display:none;position:absolute;top:50%;left:100%;transform:translateY(-50%);box-shadow:0 4px 12px #0000004d}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt],#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt]{display:block}.sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-icon[data-astro-cid-tbc4dkbt]{background:var(--color-surface-card,#ffffff0d)}.sb-nav-item[data-astro-cid-tbc4dkbt].text-primary .sb-icon[data-astro-cid-tbc4dkbt]{background:rgba(var(--color-primary-rgb,99,102,241), .1)}\n"}],"routeData":{"route":"/workspace/projects/[id]/chat","isIndex":true,"type":"page","pattern":"^\\/workspace\\/projects\\/([^/]+?)\\/chat\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"projects","dynamic":false,"spread":false}],[{"content":"id","dynamic":true,"spread":false}],[{"content":"chat","dynamic":false,"spread":false}]],"params":["id"],"component":"src/pages/workspace/projects/[id]/chat/index.astro","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"},{"type":"inline","content":"#sidebar[data-astro-cid-tbc4dkbt]{width:240px;transition:width .25s cubic-bezier(.4,0,.2,1);overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed{width:64px}#workspace-switcher-menu[data-astro-cid-tbc4dkbt]{position:fixed}.main-expanded[data-astro-cid-tbc4dkbt]{margin-left:240px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:64px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}@media (width<=1023px){.main-expanded[data-astro-cid-tbc4dkbt],.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:0}}.sb-nav-item[data-astro-cid-tbc4dkbt]{height:40px;padding:0 6px}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]{justify-content:center;padding:0}.sb-label[data-astro-cid-tbc4dkbt]{white-space:nowrap;transition:opacity .2s,width .2s}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-label[data-astro-cid-tbc4dkbt]{opacity:0;pointer-events:none;width:0;position:absolute;overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expanded[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]{display:flex!important}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapsed[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:none}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:block}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:none}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:block}.sb-tooltip[data-astro-cid-tbc4dkbt]{background:var(--color-surface-elevated,#1e1e2e);border:1px solid var(--color-border,#333);white-space:nowrap;z-index:100;pointer-events:none;border-radius:8px;margin-left:12px;padding:6px 12px;font-size:12px;font-weight:500;display:none;position:absolute;top:50%;left:100%;transform:translateY(-50%);box-shadow:0 4px 12px #0000004d}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt],#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt]{display:block}.sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-icon[data-astro-cid-tbc4dkbt]{background:var(--color-surface-card,#ffffff0d)}.sb-nav-item[data-astro-cid-tbc4dkbt].text-primary .sb-icon[data-astro-cid-tbc4dkbt]{background:rgba(var(--color-primary-rgb,99,102,241), .1)}\n"}],"routeData":{"route":"/workspace/projects/[id]","isIndex":true,"type":"page","pattern":"^\\/workspace\\/projects\\/([^/]+?)\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"projects","dynamic":false,"spread":false}],[{"content":"id","dynamic":true,"spread":false}]],"params":["id"],"component":"src/pages/workspace/projects/[id]/index.astro","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"},{"type":"inline","content":"#sidebar[data-astro-cid-tbc4dkbt]{width:240px;transition:width .25s cubic-bezier(.4,0,.2,1);overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed{width:64px}#workspace-switcher-menu[data-astro-cid-tbc4dkbt]{position:fixed}.main-expanded[data-astro-cid-tbc4dkbt]{margin-left:240px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:64px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}@media (width<=1023px){.main-expanded[data-astro-cid-tbc4dkbt],.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:0}}.sb-nav-item[data-astro-cid-tbc4dkbt]{height:40px;padding:0 6px}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]{justify-content:center;padding:0}.sb-label[data-astro-cid-tbc4dkbt]{white-space:nowrap;transition:opacity .2s,width .2s}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-label[data-astro-cid-tbc4dkbt]{opacity:0;pointer-events:none;width:0;position:absolute;overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expanded[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]{display:flex!important}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapsed[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:none}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:block}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:none}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:block}.sb-tooltip[data-astro-cid-tbc4dkbt]{background:var(--color-surface-elevated,#1e1e2e);border:1px solid var(--color-border,#333);white-space:nowrap;z-index:100;pointer-events:none;border-radius:8px;margin-left:12px;padding:6px 12px;font-size:12px;font-weight:500;display:none;position:absolute;top:50%;left:100%;transform:translateY(-50%);box-shadow:0 4px 12px #0000004d}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt],#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt]{display:block}.sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-icon[data-astro-cid-tbc4dkbt]{background:var(--color-surface-card,#ffffff0d)}.sb-nav-item[data-astro-cid-tbc4dkbt].text-primary .sb-icon[data-astro-cid-tbc4dkbt]{background:rgba(var(--color-primary-rgb,99,102,241), .1)}\n"}],"routeData":{"route":"/workspace/projects","isIndex":true,"type":"page","pattern":"^\\/workspace\\/projects\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"projects","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/projects/index.astro","pathname":"/workspace/projects","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"},{"type":"inline","content":"#sidebar[data-astro-cid-tbc4dkbt]{width:240px;transition:width .25s cubic-bezier(.4,0,.2,1);overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed{width:64px}#workspace-switcher-menu[data-astro-cid-tbc4dkbt]{position:fixed}.main-expanded[data-astro-cid-tbc4dkbt]{margin-left:240px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:64px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}@media (width<=1023px){.main-expanded[data-astro-cid-tbc4dkbt],.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:0}}.sb-nav-item[data-astro-cid-tbc4dkbt]{height:40px;padding:0 6px}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]{justify-content:center;padding:0}.sb-label[data-astro-cid-tbc4dkbt]{white-space:nowrap;transition:opacity .2s,width .2s}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-label[data-astro-cid-tbc4dkbt]{opacity:0;pointer-events:none;width:0;position:absolute;overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expanded[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]{display:flex!important}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapsed[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:none}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:block}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:none}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:block}.sb-tooltip[data-astro-cid-tbc4dkbt]{background:var(--color-surface-elevated,#1e1e2e);border:1px solid var(--color-border,#333);white-space:nowrap;z-index:100;pointer-events:none;border-radius:8px;margin-left:12px;padding:6px 12px;font-size:12px;font-weight:500;display:none;position:absolute;top:50%;left:100%;transform:translateY(-50%);box-shadow:0 4px 12px #0000004d}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt],#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt]{display:block}.sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-icon[data-astro-cid-tbc4dkbt]{background:var(--color-surface-card,#ffffff0d)}.sb-nav-item[data-astro-cid-tbc4dkbt].text-primary .sb-icon[data-astro-cid-tbc4dkbt]{background:rgba(var(--color-primary-rgb,99,102,241), .1)}\n"}],"routeData":{"route":"/workspace/queue","isIndex":true,"type":"page","pattern":"^\\/workspace\\/queue\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"queue","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/queue/index.astro","pathname":"/workspace/queue","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/queue-test","isIndex":false,"type":"page","pattern":"^\\/workspace\\/queue-test\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"queue-test","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/queue-test.astro","pathname":"/workspace/queue-test","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"},{"type":"inline","content":"#sidebar[data-astro-cid-tbc4dkbt]{width:240px;transition:width .25s cubic-bezier(.4,0,.2,1);overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed{width:64px}#workspace-switcher-menu[data-astro-cid-tbc4dkbt]{position:fixed}.main-expanded[data-astro-cid-tbc4dkbt]{margin-left:240px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:64px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}@media (width<=1023px){.main-expanded[data-astro-cid-tbc4dkbt],.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:0}}.sb-nav-item[data-astro-cid-tbc4dkbt]{height:40px;padding:0 6px}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]{justify-content:center;padding:0}.sb-label[data-astro-cid-tbc4dkbt]{white-space:nowrap;transition:opacity .2s,width .2s}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-label[data-astro-cid-tbc4dkbt]{opacity:0;pointer-events:none;width:0;position:absolute;overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expanded[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]{display:flex!important}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapsed[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:none}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:block}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:none}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:block}.sb-tooltip[data-astro-cid-tbc4dkbt]{background:var(--color-surface-elevated,#1e1e2e);border:1px solid var(--color-border,#333);white-space:nowrap;z-index:100;pointer-events:none;border-radius:8px;margin-left:12px;padding:6px 12px;font-size:12px;font-weight:500;display:none;position:absolute;top:50%;left:100%;transform:translateY(-50%);box-shadow:0 4px 12px #0000004d}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt],#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt]{display:block}.sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-icon[data-astro-cid-tbc4dkbt]{background:var(--color-surface-card,#ffffff0d)}.sb-nav-item[data-astro-cid-tbc4dkbt].text-primary .sb-icon[data-astro-cid-tbc4dkbt]{background:rgba(var(--color-primary-rgb,99,102,241), .1)}\n"}],"routeData":{"route":"/workspace/reports","isIndex":true,"type":"page","pattern":"^\\/workspace\\/reports\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"reports","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/reports/index.astro","pathname":"/workspace/reports","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/resend-invite","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/resend-invite\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"resend-invite","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/resend-invite.ts","pathname":"/workspace/resend-invite","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"}],"routeData":{"route":"/workspace/reset-password","isIndex":true,"type":"page","pattern":"^\\/workspace\\/reset-password\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"reset-password","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/reset-password/index.astro","pathname":"/workspace/reset-password","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"},{"type":"inline","content":"#sidebar[data-astro-cid-tbc4dkbt]{width:240px;transition:width .25s cubic-bezier(.4,0,.2,1);overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed{width:64px}#workspace-switcher-menu[data-astro-cid-tbc4dkbt]{position:fixed}.main-expanded[data-astro-cid-tbc4dkbt]{margin-left:240px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:64px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}@media (width<=1023px){.main-expanded[data-astro-cid-tbc4dkbt],.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:0}}.sb-nav-item[data-astro-cid-tbc4dkbt]{height:40px;padding:0 6px}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]{justify-content:center;padding:0}.sb-label[data-astro-cid-tbc4dkbt]{white-space:nowrap;transition:opacity .2s,width .2s}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-label[data-astro-cid-tbc4dkbt]{opacity:0;pointer-events:none;width:0;position:absolute;overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expanded[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]{display:flex!important}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapsed[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:none}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:block}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:none}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:block}.sb-tooltip[data-astro-cid-tbc4dkbt]{background:var(--color-surface-elevated,#1e1e2e);border:1px solid var(--color-border,#333);white-space:nowrap;z-index:100;pointer-events:none;border-radius:8px;margin-left:12px;padding:6px 12px;font-size:12px;font-weight:500;display:none;position:absolute;top:50%;left:100%;transform:translateY(-50%);box-shadow:0 4px 12px #0000004d}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt],#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt]{display:block}.sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-icon[data-astro-cid-tbc4dkbt]{background:var(--color-surface-card,#ffffff0d)}.sb-nav-item[data-astro-cid-tbc4dkbt].text-primary .sb-icon[data-astro-cid-tbc4dkbt]{background:rgba(var(--color-primary-rgb,99,102,241), .1)}\n"}],"routeData":{"route":"/workspace/rfqs/costing-audit","isIndex":false,"type":"page","pattern":"^\\/workspace\\/rfqs\\/costing-audit\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"rfqs","dynamic":false,"spread":false}],[{"content":"costing-audit","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/rfqs/costing-audit.astro","pathname":"/workspace/rfqs/costing-audit","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"},{"type":"inline","content":"#sidebar[data-astro-cid-tbc4dkbt]{width:240px;transition:width .25s cubic-bezier(.4,0,.2,1);overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed{width:64px}#workspace-switcher-menu[data-astro-cid-tbc4dkbt]{position:fixed}.main-expanded[data-astro-cid-tbc4dkbt]{margin-left:240px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:64px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}@media (width<=1023px){.main-expanded[data-astro-cid-tbc4dkbt],.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:0}}.sb-nav-item[data-astro-cid-tbc4dkbt]{height:40px;padding:0 6px}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]{justify-content:center;padding:0}.sb-label[data-astro-cid-tbc4dkbt]{white-space:nowrap;transition:opacity .2s,width .2s}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-label[data-astro-cid-tbc4dkbt]{opacity:0;pointer-events:none;width:0;position:absolute;overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expanded[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]{display:flex!important}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapsed[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:none}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:block}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:none}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:block}.sb-tooltip[data-astro-cid-tbc4dkbt]{background:var(--color-surface-elevated,#1e1e2e);border:1px solid var(--color-border,#333);white-space:nowrap;z-index:100;pointer-events:none;border-radius:8px;margin-left:12px;padding:6px 12px;font-size:12px;font-weight:500;display:none;position:absolute;top:50%;left:100%;transform:translateY(-50%);box-shadow:0 4px 12px #0000004d}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt],#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt]{display:block}.sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-icon[data-astro-cid-tbc4dkbt]{background:var(--color-surface-card,#ffffff0d)}.sb-nav-item[data-astro-cid-tbc4dkbt].text-primary .sb-icon[data-astro-cid-tbc4dkbt]{background:rgba(var(--color-primary-rgb,99,102,241), .1)}\n"}],"routeData":{"route":"/workspace/rfqs/new","isIndex":false,"type":"page","pattern":"^\\/workspace\\/rfqs\\/new\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"rfqs","dynamic":false,"spread":false}],[{"content":"new","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/rfqs/new.astro","pathname":"/workspace/rfqs/new","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"},{"type":"inline","content":"#board-scroll[data-astro-cid-rn3hlifq]{scroll-behavior:smooth}.nav-chip[data-astro-cid-rn3hlifq].active{border-color:var(--color-primary);color:var(--color-primary);background:#3b82f61a}\n#sidebar[data-astro-cid-tbc4dkbt]{width:240px;transition:width .25s cubic-bezier(.4,0,.2,1);overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed{width:64px}#workspace-switcher-menu[data-astro-cid-tbc4dkbt]{position:fixed}.main-expanded[data-astro-cid-tbc4dkbt]{margin-left:240px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:64px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}@media (width<=1023px){.main-expanded[data-astro-cid-tbc4dkbt],.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:0}}.sb-nav-item[data-astro-cid-tbc4dkbt]{height:40px;padding:0 6px}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]{justify-content:center;padding:0}.sb-label[data-astro-cid-tbc4dkbt]{white-space:nowrap;transition:opacity .2s,width .2s}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-label[data-astro-cid-tbc4dkbt]{opacity:0;pointer-events:none;width:0;position:absolute;overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expanded[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]{display:flex!important}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapsed[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:none}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:block}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:none}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:block}.sb-tooltip[data-astro-cid-tbc4dkbt]{background:var(--color-surface-elevated,#1e1e2e);border:1px solid var(--color-border,#333);white-space:nowrap;z-index:100;pointer-events:none;border-radius:8px;margin-left:12px;padding:6px 12px;font-size:12px;font-weight:500;display:none;position:absolute;top:50%;left:100%;transform:translateY(-50%);box-shadow:0 4px 12px #0000004d}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt],#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt]{display:block}.sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-icon[data-astro-cid-tbc4dkbt]{background:var(--color-surface-card,#ffffff0d)}.sb-nav-item[data-astro-cid-tbc4dkbt].text-primary .sb-icon[data-astro-cid-tbc4dkbt]{background:rgba(var(--color-primary-rgb,99,102,241), .1)}\n"}],"routeData":{"route":"/workspace/rfqs/pipeline","isIndex":false,"type":"page","pattern":"^\\/workspace\\/rfqs\\/pipeline\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"rfqs","dynamic":false,"spread":false}],[{"content":"pipeline","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/rfqs/pipeline.astro","pathname":"/workspace/rfqs/pipeline","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"},{"type":"inline","content":"#sidebar[data-astro-cid-tbc4dkbt]{width:240px;transition:width .25s cubic-bezier(.4,0,.2,1);overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed{width:64px}#workspace-switcher-menu[data-astro-cid-tbc4dkbt]{position:fixed}.main-expanded[data-astro-cid-tbc4dkbt]{margin-left:240px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:64px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}@media (width<=1023px){.main-expanded[data-astro-cid-tbc4dkbt],.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:0}}.sb-nav-item[data-astro-cid-tbc4dkbt]{height:40px;padding:0 6px}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]{justify-content:center;padding:0}.sb-label[data-astro-cid-tbc4dkbt]{white-space:nowrap;transition:opacity .2s,width .2s}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-label[data-astro-cid-tbc4dkbt]{opacity:0;pointer-events:none;width:0;position:absolute;overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expanded[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]{display:flex!important}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapsed[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:none}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:block}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:none}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:block}.sb-tooltip[data-astro-cid-tbc4dkbt]{background:var(--color-surface-elevated,#1e1e2e);border:1px solid var(--color-border,#333);white-space:nowrap;z-index:100;pointer-events:none;border-radius:8px;margin-left:12px;padding:6px 12px;font-size:12px;font-weight:500;display:none;position:absolute;top:50%;left:100%;transform:translateY(-50%);box-shadow:0 4px 12px #0000004d}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt],#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt]{display:block}.sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-icon[data-astro-cid-tbc4dkbt]{background:var(--color-surface-card,#ffffff0d)}.sb-nav-item[data-astro-cid-tbc4dkbt].text-primary .sb-icon[data-astro-cid-tbc4dkbt]{background:rgba(var(--color-primary-rgb,99,102,241), .1)}\n"}],"routeData":{"route":"/workspace/rfqs/reviews","isIndex":false,"type":"page","pattern":"^\\/workspace\\/rfqs\\/reviews\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"rfqs","dynamic":false,"spread":false}],[{"content":"reviews","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/rfqs/reviews.astro","pathname":"/workspace/rfqs/reviews","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/rfqs/[id]/attachments/[attachmentId]","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/rfqs\\/([^/]+?)\\/attachments\\/([^/]+?)\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"rfqs","dynamic":false,"spread":false}],[{"content":"id","dynamic":true,"spread":false}],[{"content":"attachments","dynamic":false,"spread":false}],[{"content":"attachmentId","dynamic":true,"spread":false}]],"params":["id","attachmentId"],"component":"src/pages/workspace/rfqs/[id]/attachments/[attachmentId].ts","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"},{"type":"inline","content":"#sidebar[data-astro-cid-tbc4dkbt]{width:240px;transition:width .25s cubic-bezier(.4,0,.2,1);overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed{width:64px}#workspace-switcher-menu[data-astro-cid-tbc4dkbt]{position:fixed}.main-expanded[data-astro-cid-tbc4dkbt]{margin-left:240px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:64px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}@media (width<=1023px){.main-expanded[data-astro-cid-tbc4dkbt],.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:0}}.sb-nav-item[data-astro-cid-tbc4dkbt]{height:40px;padding:0 6px}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]{justify-content:center;padding:0}.sb-label[data-astro-cid-tbc4dkbt]{white-space:nowrap;transition:opacity .2s,width .2s}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-label[data-astro-cid-tbc4dkbt]{opacity:0;pointer-events:none;width:0;position:absolute;overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expanded[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]{display:flex!important}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapsed[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:none}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:block}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:none}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:block}.sb-tooltip[data-astro-cid-tbc4dkbt]{background:var(--color-surface-elevated,#1e1e2e);border:1px solid var(--color-border,#333);white-space:nowrap;z-index:100;pointer-events:none;border-radius:8px;margin-left:12px;padding:6px 12px;font-size:12px;font-weight:500;display:none;position:absolute;top:50%;left:100%;transform:translateY(-50%);box-shadow:0 4px 12px #0000004d}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt],#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt]{display:block}.sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-icon[data-astro-cid-tbc4dkbt]{background:var(--color-surface-card,#ffffff0d)}.sb-nav-item[data-astro-cid-tbc4dkbt].text-primary .sb-icon[data-astro-cid-tbc4dkbt]{background:rgba(var(--color-primary-rgb,99,102,241), .1)}\n"}],"routeData":{"route":"/workspace/rfqs/[id]/costing/[sheetId]","isIndex":false,"type":"page","pattern":"^\\/workspace\\/rfqs\\/([^/]+?)\\/costing\\/([^/]+?)\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"rfqs","dynamic":false,"spread":false}],[{"content":"id","dynamic":true,"spread":false}],[{"content":"costing","dynamic":false,"spread":false}],[{"content":"sheetId","dynamic":true,"spread":false}]],"params":["id","sheetId"],"component":"src/pages/workspace/rfqs/[id]/costing/[sheetId].astro","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"},{"type":"inline","content":"#sidebar[data-astro-cid-tbc4dkbt]{width:240px;transition:width .25s cubic-bezier(.4,0,.2,1);overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed{width:64px}#workspace-switcher-menu[data-astro-cid-tbc4dkbt]{position:fixed}.main-expanded[data-astro-cid-tbc4dkbt]{margin-left:240px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:64px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}@media (width<=1023px){.main-expanded[data-astro-cid-tbc4dkbt],.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:0}}.sb-nav-item[data-astro-cid-tbc4dkbt]{height:40px;padding:0 6px}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]{justify-content:center;padding:0}.sb-label[data-astro-cid-tbc4dkbt]{white-space:nowrap;transition:opacity .2s,width .2s}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-label[data-astro-cid-tbc4dkbt]{opacity:0;pointer-events:none;width:0;position:absolute;overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expanded[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]{display:flex!important}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapsed[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:none}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:block}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:none}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:block}.sb-tooltip[data-astro-cid-tbc4dkbt]{background:var(--color-surface-elevated,#1e1e2e);border:1px solid var(--color-border,#333);white-space:nowrap;z-index:100;pointer-events:none;border-radius:8px;margin-left:12px;padding:6px 12px;font-size:12px;font-weight:500;display:none;position:absolute;top:50%;left:100%;transform:translateY(-50%);box-shadow:0 4px 12px #0000004d}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt],#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt]{display:block}.sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-icon[data-astro-cid-tbc4dkbt]{background:var(--color-surface-card,#ffffff0d)}.sb-nav-item[data-astro-cid-tbc4dkbt].text-primary .sb-icon[data-astro-cid-tbc4dkbt]{background:rgba(var(--color-primary-rgb,99,102,241), .1)}\n"}],"routeData":{"route":"/workspace/rfqs/[id]/costing","isIndex":true,"type":"page","pattern":"^\\/workspace\\/rfqs\\/([^/]+?)\\/costing\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"rfqs","dynamic":false,"spread":false}],[{"content":"id","dynamic":true,"spread":false}],[{"content":"costing","dynamic":false,"spread":false}]],"params":["id"],"component":"src/pages/workspace/rfqs/[id]/costing/index.astro","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/rfqs/[id]/documents/commercial-quotation","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/rfqs\\/([^/]+?)\\/documents\\/commercial-quotation\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"rfqs","dynamic":false,"spread":false}],[{"content":"id","dynamic":true,"spread":false}],[{"content":"documents","dynamic":false,"spread":false}],[{"content":"commercial-quotation","dynamic":false,"spread":false}]],"params":["id"],"component":"src/pages/workspace/rfqs/[id]/documents/commercial-quotation.ts","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/rfqs/[id]/documents/customer-pricing","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/rfqs\\/([^/]+?)\\/documents\\/customer-pricing\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"rfqs","dynamic":false,"spread":false}],[{"content":"id","dynamic":true,"spread":false}],[{"content":"documents","dynamic":false,"spread":false}],[{"content":"customer-pricing","dynamic":false,"spread":false}]],"params":["id"],"component":"src/pages/workspace/rfqs/[id]/documents/customer-pricing.ts","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/rfqs/[id]/documents/customer-pricing-quote","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/rfqs\\/([^/]+?)\\/documents\\/customer-pricing-quote\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"rfqs","dynamic":false,"spread":false}],[{"content":"id","dynamic":true,"spread":false}],[{"content":"documents","dynamic":false,"spread":false}],[{"content":"customer-pricing-quote","dynamic":false,"spread":false}]],"params":["id"],"component":"src/pages/workspace/rfqs/[id]/documents/customer-pricing-quote.ts","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/rfqs/[id]/documents/department-handoff","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/rfqs\\/([^/]+?)\\/documents\\/department-handoff\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"rfqs","dynamic":false,"spread":false}],[{"content":"id","dynamic":true,"spread":false}],[{"content":"documents","dynamic":false,"spread":false}],[{"content":"department-handoff","dynamic":false,"spread":false}]],"params":["id"],"component":"src/pages/workspace/rfqs/[id]/documents/department-handoff.ts","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/rfqs/[id]/documents/dept/[slug]","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/rfqs\\/([^/]+?)\\/documents\\/dept\\/([^/]+?)\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"rfqs","dynamic":false,"spread":false}],[{"content":"id","dynamic":true,"spread":false}],[{"content":"documents","dynamic":false,"spread":false}],[{"content":"dept","dynamic":false,"spread":false}],[{"content":"slug","dynamic":true,"spread":false}]],"params":["id","slug"],"component":"src/pages/workspace/rfqs/[id]/documents/dept/[slug].ts","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/rfqs/[id]/documents/download-all","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/rfqs\\/([^/]+?)\\/documents\\/download-all\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"rfqs","dynamic":false,"spread":false}],[{"content":"id","dynamic":true,"spread":false}],[{"content":"documents","dynamic":false,"spread":false}],[{"content":"download-all","dynamic":false,"spread":false}]],"params":["id"],"component":"src/pages/workspace/rfqs/[id]/documents/download-all.ts","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/rfqs/[id]/documents/management-review","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/rfqs\\/([^/]+?)\\/documents\\/management-review\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"rfqs","dynamic":false,"spread":false}],[{"content":"id","dynamic":true,"spread":false}],[{"content":"documents","dynamic":false,"spread":false}],[{"content":"management-review","dynamic":false,"spread":false}]],"params":["id"],"component":"src/pages/workspace/rfqs/[id]/documents/management-review.ts","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/rfqs/[id]/documents/material-review","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/rfqs\\/([^/]+?)\\/documents\\/material-review\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"rfqs","dynamic":false,"spread":false}],[{"content":"id","dynamic":true,"spread":false}],[{"content":"documents","dynamic":false,"spread":false}],[{"content":"material-review","dynamic":false,"spread":false}]],"params":["id"],"component":"src/pages/workspace/rfqs/[id]/documents/material-review.ts","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/rfqs/[id]/documents/mfg-review","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/rfqs\\/([^/]+?)\\/documents\\/mfg-review\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"rfqs","dynamic":false,"spread":false}],[{"content":"id","dynamic":true,"spread":false}],[{"content":"documents","dynamic":false,"spread":false}],[{"content":"mfg-review","dynamic":false,"spread":false}]],"params":["id"],"component":"src/pages/workspace/rfqs/[id]/documents/mfg-review.ts","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/rfqs/[id]/documents/pd-consolidation","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/rfqs\\/([^/]+?)\\/documents\\/pd-consolidation\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"rfqs","dynamic":false,"spread":false}],[{"content":"id","dynamic":true,"spread":false}],[{"content":"documents","dynamic":false,"spread":false}],[{"content":"pd-consolidation","dynamic":false,"spread":false}]],"params":["id"],"component":"src/pages/workspace/rfqs/[id]/documents/pd-consolidation.ts","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/rfqs/[id]/documents/quote-ready","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/rfqs\\/([^/]+?)\\/documents\\/quote-ready\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"rfqs","dynamic":false,"spread":false}],[{"content":"id","dynamic":true,"spread":false}],[{"content":"documents","dynamic":false,"spread":false}],[{"content":"quote-ready","dynamic":false,"spread":false}]],"params":["id"],"component":"src/pages/workspace/rfqs/[id]/documents/quote-ready.ts","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/rfqs/[id]/documents/quote-revisions","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/rfqs\\/([^/]+?)\\/documents\\/quote-revisions\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"rfqs","dynamic":false,"spread":false}],[{"content":"id","dynamic":true,"spread":false}],[{"content":"documents","dynamic":false,"spread":false}],[{"content":"quote-revisions","dynamic":false,"spread":false}]],"params":["id"],"component":"src/pages/workspace/rfqs/[id]/documents/quote-revisions.ts","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/rfqs/[id]/documents/quote-submitted","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/rfqs\\/([^/]+?)\\/documents\\/quote-submitted\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"rfqs","dynamic":false,"spread":false}],[{"content":"id","dynamic":true,"spread":false}],[{"content":"documents","dynamic":false,"spread":false}],[{"content":"quote-submitted","dynamic":false,"spread":false}]],"params":["id"],"component":"src/pages/workspace/rfqs/[id]/documents/quote-submitted.ts","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/rfqs/[id]/documents/response-summary","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/rfqs\\/([^/]+?)\\/documents\\/response-summary\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"rfqs","dynamic":false,"spread":false}],[{"content":"id","dynamic":true,"spread":false}],[{"content":"documents","dynamic":false,"spread":false}],[{"content":"response-summary","dynamic":false,"spread":false}]],"params":["id"],"component":"src/pages/workspace/rfqs/[id]/documents/response-summary.ts","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/rfqs/[id]/documents/sourcing-review","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/rfqs\\/([^/]+?)\\/documents\\/sourcing-review\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"rfqs","dynamic":false,"spread":false}],[{"content":"id","dynamic":true,"spread":false}],[{"content":"documents","dynamic":false,"spread":false}],[{"content":"sourcing-review","dynamic":false,"spread":false}]],"params":["id"],"component":"src/pages/workspace/rfqs/[id]/documents/sourcing-review.ts","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/rfqs/[id]/documents/tool-eng-review","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/rfqs\\/([^/]+?)\\/documents\\/tool-eng-review\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"rfqs","dynamic":false,"spread":false}],[{"content":"id","dynamic":true,"spread":false}],[{"content":"documents","dynamic":false,"spread":false}],[{"content":"tool-eng-review","dynamic":false,"spread":false}]],"params":["id"],"component":"src/pages/workspace/rfqs/[id]/documents/tool-eng-review.ts","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/rfqs/[id]/documents/[param]","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/rfqs\\/([^/]+?)\\/documents\\/([^/]+?)\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"rfqs","dynamic":false,"spread":false}],[{"content":"id","dynamic":true,"spread":false}],[{"content":"documents","dynamic":false,"spread":false}],[{"content":"param","dynamic":true,"spread":false}]],"params":["id","param"],"component":"src/pages/workspace/rfqs/[id]/documents/[param].ts","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/rfqs/[id]/documents","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/rfqs\\/([^/]+?)\\/documents\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"rfqs","dynamic":false,"spread":false}],[{"content":"id","dynamic":true,"spread":false}],[{"content":"documents","dynamic":false,"spread":false}]],"params":["id"],"component":"src/pages/workspace/rfqs/[id]/documents.ts","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"},{"type":"inline","content":"#sidebar[data-astro-cid-tbc4dkbt]{width:240px;transition:width .25s cubic-bezier(.4,0,.2,1);overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed{width:64px}#workspace-switcher-menu[data-astro-cid-tbc4dkbt]{position:fixed}.main-expanded[data-astro-cid-tbc4dkbt]{margin-left:240px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:64px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}@media (width<=1023px){.main-expanded[data-astro-cid-tbc4dkbt],.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:0}}.sb-nav-item[data-astro-cid-tbc4dkbt]{height:40px;padding:0 6px}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]{justify-content:center;padding:0}.sb-label[data-astro-cid-tbc4dkbt]{white-space:nowrap;transition:opacity .2s,width .2s}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-label[data-astro-cid-tbc4dkbt]{opacity:0;pointer-events:none;width:0;position:absolute;overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expanded[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]{display:flex!important}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapsed[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:none}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:block}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:none}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:block}.sb-tooltip[data-astro-cid-tbc4dkbt]{background:var(--color-surface-elevated,#1e1e2e);border:1px solid var(--color-border,#333);white-space:nowrap;z-index:100;pointer-events:none;border-radius:8px;margin-left:12px;padding:6px 12px;font-size:12px;font-weight:500;display:none;position:absolute;top:50%;left:100%;transform:translateY(-50%);box-shadow:0 4px 12px #0000004d}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt],#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt]{display:block}.sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-icon[data-astro-cid-tbc4dkbt]{background:var(--color-surface-card,#ffffff0d)}.sb-nav-item[data-astro-cid-tbc4dkbt].text-primary .sb-icon[data-astro-cid-tbc4dkbt]{background:rgba(var(--color-primary-rgb,99,102,241), .1)}\n"}],"routeData":{"route":"/workspace/rfqs/[id]/quotations","isIndex":false,"type":"page","pattern":"^\\/workspace\\/rfqs\\/([^/]+?)\\/quotations\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"rfqs","dynamic":false,"spread":false}],[{"content":"id","dynamic":true,"spread":false}],[{"content":"quotations","dynamic":false,"spread":false}]],"params":["id"],"component":"src/pages/workspace/rfqs/[id]/quotations.astro","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/rfqs/[id]/review-files/[fileId]","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/rfqs\\/([^/]+?)\\/review-files\\/([^/]+?)\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"rfqs","dynamic":false,"spread":false}],[{"content":"id","dynamic":true,"spread":false}],[{"content":"review-files","dynamic":false,"spread":false}],[{"content":"fileId","dynamic":true,"spread":false}]],"params":["id","fileId"],"component":"src/pages/workspace/rfqs/[id]/review-files/[fileId].ts","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/rfqs/[id]/workflow","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/rfqs\\/([^/]+?)\\/workflow\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"rfqs","dynamic":false,"spread":false}],[{"content":"id","dynamic":true,"spread":false}],[{"content":"workflow","dynamic":false,"spread":false}]],"params":["id"],"component":"src/pages/workspace/rfqs/[id]/workflow.ts","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"},{"type":"inline","content":"#sidebar[data-astro-cid-tbc4dkbt]{width:240px;transition:width .25s cubic-bezier(.4,0,.2,1);overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed{width:64px}#workspace-switcher-menu[data-astro-cid-tbc4dkbt]{position:fixed}.main-expanded[data-astro-cid-tbc4dkbt]{margin-left:240px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:64px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}@media (width<=1023px){.main-expanded[data-astro-cid-tbc4dkbt],.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:0}}.sb-nav-item[data-astro-cid-tbc4dkbt]{height:40px;padding:0 6px}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]{justify-content:center;padding:0}.sb-label[data-astro-cid-tbc4dkbt]{white-space:nowrap;transition:opacity .2s,width .2s}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-label[data-astro-cid-tbc4dkbt]{opacity:0;pointer-events:none;width:0;position:absolute;overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expanded[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]{display:flex!important}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapsed[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:none}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:block}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:none}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:block}.sb-tooltip[data-astro-cid-tbc4dkbt]{background:var(--color-surface-elevated,#1e1e2e);border:1px solid var(--color-border,#333);white-space:nowrap;z-index:100;pointer-events:none;border-radius:8px;margin-left:12px;padding:6px 12px;font-size:12px;font-weight:500;display:none;position:absolute;top:50%;left:100%;transform:translateY(-50%);box-shadow:0 4px 12px #0000004d}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt],#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt]{display:block}.sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-icon[data-astro-cid-tbc4dkbt]{background:var(--color-surface-card,#ffffff0d)}.sb-nav-item[data-astro-cid-tbc4dkbt].text-primary .sb-icon[data-astro-cid-tbc4dkbt]{background:rgba(var(--color-primary-rgb,99,102,241), .1)}\n"}],"routeData":{"route":"/workspace/rfqs/[id]","isIndex":true,"type":"page","pattern":"^\\/workspace\\/rfqs\\/([^/]+?)\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"rfqs","dynamic":false,"spread":false}],[{"content":"id","dynamic":true,"spread":false}]],"params":["id"],"component":"src/pages/workspace/rfqs/[id]/index.astro","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"},{"type":"inline","content":"#sidebar[data-astro-cid-tbc4dkbt]{width:240px;transition:width .25s cubic-bezier(.4,0,.2,1);overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed{width:64px}#workspace-switcher-menu[data-astro-cid-tbc4dkbt]{position:fixed}.main-expanded[data-astro-cid-tbc4dkbt]{margin-left:240px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:64px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}@media (width<=1023px){.main-expanded[data-astro-cid-tbc4dkbt],.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:0}}.sb-nav-item[data-astro-cid-tbc4dkbt]{height:40px;padding:0 6px}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]{justify-content:center;padding:0}.sb-label[data-astro-cid-tbc4dkbt]{white-space:nowrap;transition:opacity .2s,width .2s}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-label[data-astro-cid-tbc4dkbt]{opacity:0;pointer-events:none;width:0;position:absolute;overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expanded[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]{display:flex!important}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapsed[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:none}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:block}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:none}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:block}.sb-tooltip[data-astro-cid-tbc4dkbt]{background:var(--color-surface-elevated,#1e1e2e);border:1px solid var(--color-border,#333);white-space:nowrap;z-index:100;pointer-events:none;border-radius:8px;margin-left:12px;padding:6px 12px;font-size:12px;font-weight:500;display:none;position:absolute;top:50%;left:100%;transform:translateY(-50%);box-shadow:0 4px 12px #0000004d}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt],#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt]{display:block}.sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-icon[data-astro-cid-tbc4dkbt]{background:var(--color-surface-card,#ffffff0d)}.sb-nav-item[data-astro-cid-tbc4dkbt].text-primary .sb-icon[data-astro-cid-tbc4dkbt]{background:rgba(var(--color-primary-rgb,99,102,241), .1)}\n"}],"routeData":{"route":"/workspace/rfqs","isIndex":true,"type":"page","pattern":"^\\/workspace\\/rfqs\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"rfqs","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/rfqs/index.astro","pathname":"/workspace/rfqs","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"},{"type":"inline","content":"#sidebar[data-astro-cid-tbc4dkbt]{width:240px;transition:width .25s cubic-bezier(.4,0,.2,1);overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed{width:64px}#workspace-switcher-menu[data-astro-cid-tbc4dkbt]{position:fixed}.main-expanded[data-astro-cid-tbc4dkbt]{margin-left:240px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:64px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}@media (width<=1023px){.main-expanded[data-astro-cid-tbc4dkbt],.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:0}}.sb-nav-item[data-astro-cid-tbc4dkbt]{height:40px;padding:0 6px}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]{justify-content:center;padding:0}.sb-label[data-astro-cid-tbc4dkbt]{white-space:nowrap;transition:opacity .2s,width .2s}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-label[data-astro-cid-tbc4dkbt]{opacity:0;pointer-events:none;width:0;position:absolute;overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expanded[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]{display:flex!important}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapsed[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:none}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:block}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:none}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:block}.sb-tooltip[data-astro-cid-tbc4dkbt]{background:var(--color-surface-elevated,#1e1e2e);border:1px solid var(--color-border,#333);white-space:nowrap;z-index:100;pointer-events:none;border-radius:8px;margin-left:12px;padding:6px 12px;font-size:12px;font-weight:500;display:none;position:absolute;top:50%;left:100%;transform:translateY(-50%);box-shadow:0 4px 12px #0000004d}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt],#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt]{display:block}.sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-icon[data-astro-cid-tbc4dkbt]{background:var(--color-surface-card,#ffffff0d)}.sb-nav-item[data-astro-cid-tbc4dkbt].text-primary .sb-icon[data-astro-cid-tbc4dkbt]{background:rgba(var(--color-primary-rgb,99,102,241), .1)}\n"}],"routeData":{"route":"/workspace/search","isIndex":true,"type":"page","pattern":"^\\/workspace\\/search\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"search","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/search/index.astro","pathname":"/workspace/search","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/seed-demo","isIndex":false,"type":"endpoint","pattern":"^\\/workspace\\/seed-demo\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"seed-demo","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/seed-demo.ts","pathname":"/workspace/seed-demo","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"},{"type":"inline","content":"#sidebar[data-astro-cid-tbc4dkbt]{width:240px;transition:width .25s cubic-bezier(.4,0,.2,1);overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed{width:64px}#workspace-switcher-menu[data-astro-cid-tbc4dkbt]{position:fixed}.main-expanded[data-astro-cid-tbc4dkbt]{margin-left:240px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:64px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}@media (width<=1023px){.main-expanded[data-astro-cid-tbc4dkbt],.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:0}}.sb-nav-item[data-astro-cid-tbc4dkbt]{height:40px;padding:0 6px}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]{justify-content:center;padding:0}.sb-label[data-astro-cid-tbc4dkbt]{white-space:nowrap;transition:opacity .2s,width .2s}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-label[data-astro-cid-tbc4dkbt]{opacity:0;pointer-events:none;width:0;position:absolute;overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expanded[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]{display:flex!important}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapsed[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:none}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:block}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:none}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:block}.sb-tooltip[data-astro-cid-tbc4dkbt]{background:var(--color-surface-elevated,#1e1e2e);border:1px solid var(--color-border,#333);white-space:nowrap;z-index:100;pointer-events:none;border-radius:8px;margin-left:12px;padding:6px 12px;font-size:12px;font-weight:500;display:none;position:absolute;top:50%;left:100%;transform:translateY(-50%);box-shadow:0 4px 12px #0000004d}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt],#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt]{display:block}.sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-icon[data-astro-cid-tbc4dkbt]{background:var(--color-surface-card,#ffffff0d)}.sb-nav-item[data-astro-cid-tbc4dkbt].text-primary .sb-icon[data-astro-cid-tbc4dkbt]{background:rgba(var(--color-primary-rgb,99,102,241), .1)}\n"}],"routeData":{"route":"/workspace/settings/audit-logs","isIndex":false,"type":"page","pattern":"^\\/workspace\\/settings\\/audit-logs\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"settings","dynamic":false,"spread":false}],[{"content":"audit-logs","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/settings/audit-logs.astro","pathname":"/workspace/settings/audit-logs","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"},{"type":"inline","content":"#sidebar[data-astro-cid-tbc4dkbt]{width:240px;transition:width .25s cubic-bezier(.4,0,.2,1);overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed{width:64px}#workspace-switcher-menu[data-astro-cid-tbc4dkbt]{position:fixed}.main-expanded[data-astro-cid-tbc4dkbt]{margin-left:240px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:64px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}@media (width<=1023px){.main-expanded[data-astro-cid-tbc4dkbt],.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:0}}.sb-nav-item[data-astro-cid-tbc4dkbt]{height:40px;padding:0 6px}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]{justify-content:center;padding:0}.sb-label[data-astro-cid-tbc4dkbt]{white-space:nowrap;transition:opacity .2s,width .2s}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-label[data-astro-cid-tbc4dkbt]{opacity:0;pointer-events:none;width:0;position:absolute;overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expanded[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]{display:flex!important}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapsed[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:none}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:block}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:none}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:block}.sb-tooltip[data-astro-cid-tbc4dkbt]{background:var(--color-surface-elevated,#1e1e2e);border:1px solid var(--color-border,#333);white-space:nowrap;z-index:100;pointer-events:none;border-radius:8px;margin-left:12px;padding:6px 12px;font-size:12px;font-weight:500;display:none;position:absolute;top:50%;left:100%;transform:translateY(-50%);box-shadow:0 4px 12px #0000004d}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt],#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt]{display:block}.sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-icon[data-astro-cid-tbc4dkbt]{background:var(--color-surface-card,#ffffff0d)}.sb-nav-item[data-astro-cid-tbc4dkbt].text-primary .sb-icon[data-astro-cid-tbc4dkbt]{background:rgba(var(--color-primary-rgb,99,102,241), .1)}\n"}],"routeData":{"route":"/workspace/settings/calendars/[id]/exceptions","isIndex":true,"type":"page","pattern":"^\\/workspace\\/settings\\/calendars\\/([^/]+?)\\/exceptions\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"settings","dynamic":false,"spread":false}],[{"content":"calendars","dynamic":false,"spread":false}],[{"content":"id","dynamic":true,"spread":false}],[{"content":"exceptions","dynamic":false,"spread":false}]],"params":["id"],"component":"src/pages/workspace/settings/calendars/[id]/exceptions/index.astro","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"},{"type":"inline","content":"#sidebar[data-astro-cid-tbc4dkbt]{width:240px;transition:width .25s cubic-bezier(.4,0,.2,1);overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed{width:64px}#workspace-switcher-menu[data-astro-cid-tbc4dkbt]{position:fixed}.main-expanded[data-astro-cid-tbc4dkbt]{margin-left:240px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:64px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}@media (width<=1023px){.main-expanded[data-astro-cid-tbc4dkbt],.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:0}}.sb-nav-item[data-astro-cid-tbc4dkbt]{height:40px;padding:0 6px}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]{justify-content:center;padding:0}.sb-label[data-astro-cid-tbc4dkbt]{white-space:nowrap;transition:opacity .2s,width .2s}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-label[data-astro-cid-tbc4dkbt]{opacity:0;pointer-events:none;width:0;position:absolute;overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expanded[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]{display:flex!important}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapsed[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:none}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:block}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:none}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:block}.sb-tooltip[data-astro-cid-tbc4dkbt]{background:var(--color-surface-elevated,#1e1e2e);border:1px solid var(--color-border,#333);white-space:nowrap;z-index:100;pointer-events:none;border-radius:8px;margin-left:12px;padding:6px 12px;font-size:12px;font-weight:500;display:none;position:absolute;top:50%;left:100%;transform:translateY(-50%);box-shadow:0 4px 12px #0000004d}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt],#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt]{display:block}.sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-icon[data-astro-cid-tbc4dkbt]{background:var(--color-surface-card,#ffffff0d)}.sb-nav-item[data-astro-cid-tbc4dkbt].text-primary .sb-icon[data-astro-cid-tbc4dkbt]{background:rgba(var(--color-primary-rgb,99,102,241), .1)}\n"}],"routeData":{"route":"/workspace/settings/calendars/[id]","isIndex":false,"type":"page","pattern":"^\\/workspace\\/settings\\/calendars\\/([^/]+?)\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"settings","dynamic":false,"spread":false}],[{"content":"calendars","dynamic":false,"spread":false}],[{"content":"id","dynamic":true,"spread":false}]],"params":["id"],"component":"src/pages/workspace/settings/calendars/[id].astro","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"},{"type":"inline","content":"#sidebar[data-astro-cid-tbc4dkbt]{width:240px;transition:width .25s cubic-bezier(.4,0,.2,1);overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed{width:64px}#workspace-switcher-menu[data-astro-cid-tbc4dkbt]{position:fixed}.main-expanded[data-astro-cid-tbc4dkbt]{margin-left:240px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:64px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}@media (width<=1023px){.main-expanded[data-astro-cid-tbc4dkbt],.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:0}}.sb-nav-item[data-astro-cid-tbc4dkbt]{height:40px;padding:0 6px}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]{justify-content:center;padding:0}.sb-label[data-astro-cid-tbc4dkbt]{white-space:nowrap;transition:opacity .2s,width .2s}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-label[data-astro-cid-tbc4dkbt]{opacity:0;pointer-events:none;width:0;position:absolute;overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expanded[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]{display:flex!important}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapsed[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:none}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:block}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:none}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:block}.sb-tooltip[data-astro-cid-tbc4dkbt]{background:var(--color-surface-elevated,#1e1e2e);border:1px solid var(--color-border,#333);white-space:nowrap;z-index:100;pointer-events:none;border-radius:8px;margin-left:12px;padding:6px 12px;font-size:12px;font-weight:500;display:none;position:absolute;top:50%;left:100%;transform:translateY(-50%);box-shadow:0 4px 12px #0000004d}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt],#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt]{display:block}.sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-icon[data-astro-cid-tbc4dkbt]{background:var(--color-surface-card,#ffffff0d)}.sb-nav-item[data-astro-cid-tbc4dkbt].text-primary .sb-icon[data-astro-cid-tbc4dkbt]{background:rgba(var(--color-primary-rgb,99,102,241), .1)}\n"}],"routeData":{"route":"/workspace/settings/calendars","isIndex":true,"type":"page","pattern":"^\\/workspace\\/settings\\/calendars\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"settings","dynamic":false,"spread":false}],[{"content":"calendars","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/settings/calendars/index.astro","pathname":"/workspace/settings/calendars","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/settings/customer-team-mapping","isIndex":false,"type":"page","pattern":"^\\/workspace\\/settings\\/customer-team-mapping\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"settings","dynamic":false,"spread":false}],[{"content":"customer-team-mapping","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/settings/customer-team-mapping.astro","pathname":"/workspace/settings/customer-team-mapping","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"},{"type":"inline","content":"#sidebar[data-astro-cid-tbc4dkbt]{width:240px;transition:width .25s cubic-bezier(.4,0,.2,1);overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed{width:64px}#workspace-switcher-menu[data-astro-cid-tbc4dkbt]{position:fixed}.main-expanded[data-astro-cid-tbc4dkbt]{margin-left:240px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:64px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}@media (width<=1023px){.main-expanded[data-astro-cid-tbc4dkbt],.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:0}}.sb-nav-item[data-astro-cid-tbc4dkbt]{height:40px;padding:0 6px}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]{justify-content:center;padding:0}.sb-label[data-astro-cid-tbc4dkbt]{white-space:nowrap;transition:opacity .2s,width .2s}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-label[data-astro-cid-tbc4dkbt]{opacity:0;pointer-events:none;width:0;position:absolute;overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expanded[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]{display:flex!important}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapsed[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:none}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:block}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:none}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:block}.sb-tooltip[data-astro-cid-tbc4dkbt]{background:var(--color-surface-elevated,#1e1e2e);border:1px solid var(--color-border,#333);white-space:nowrap;z-index:100;pointer-events:none;border-radius:8px;margin-left:12px;padding:6px 12px;font-size:12px;font-weight:500;display:none;position:absolute;top:50%;left:100%;transform:translateY(-50%);box-shadow:0 4px 12px #0000004d}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt],#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt]{display:block}.sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-icon[data-astro-cid-tbc4dkbt]{background:var(--color-surface-card,#ffffff0d)}.sb-nav-item[data-astro-cid-tbc4dkbt].text-primary .sb-icon[data-astro-cid-tbc4dkbt]{background:rgba(var(--color-primary-rgb,99,102,241), .1)}\n"}],"routeData":{"route":"/workspace/settings/departments","isIndex":false,"type":"page","pattern":"^\\/workspace\\/settings\\/departments\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"settings","dynamic":false,"spread":false}],[{"content":"departments","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/settings/departments.astro","pathname":"/workspace/settings/departments","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/workspace/settings/project-team-mapping","isIndex":false,"type":"page","pattern":"^\\/workspace\\/settings\\/project-team-mapping\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"settings","dynamic":false,"spread":false}],[{"content":"project-team-mapping","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/settings/project-team-mapping.astro","pathname":"/workspace/settings/project-team-mapping","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"},{"type":"inline","content":"#sidebar[data-astro-cid-tbc4dkbt]{width:240px;transition:width .25s cubic-bezier(.4,0,.2,1);overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed{width:64px}#workspace-switcher-menu[data-astro-cid-tbc4dkbt]{position:fixed}.main-expanded[data-astro-cid-tbc4dkbt]{margin-left:240px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:64px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}@media (width<=1023px){.main-expanded[data-astro-cid-tbc4dkbt],.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:0}}.sb-nav-item[data-astro-cid-tbc4dkbt]{height:40px;padding:0 6px}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]{justify-content:center;padding:0}.sb-label[data-astro-cid-tbc4dkbt]{white-space:nowrap;transition:opacity .2s,width .2s}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-label[data-astro-cid-tbc4dkbt]{opacity:0;pointer-events:none;width:0;position:absolute;overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expanded[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]{display:flex!important}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapsed[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:none}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:block}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:none}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:block}.sb-tooltip[data-astro-cid-tbc4dkbt]{background:var(--color-surface-elevated,#1e1e2e);border:1px solid var(--color-border,#333);white-space:nowrap;z-index:100;pointer-events:none;border-radius:8px;margin-left:12px;padding:6px 12px;font-size:12px;font-weight:500;display:none;position:absolute;top:50%;left:100%;transform:translateY(-50%);box-shadow:0 4px 12px #0000004d}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt],#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt]{display:block}.sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-icon[data-astro-cid-tbc4dkbt]{background:var(--color-surface-card,#ffffff0d)}.sb-nav-item[data-astro-cid-tbc4dkbt].text-primary .sb-icon[data-astro-cid-tbc4dkbt]{background:rgba(var(--color-primary-rgb,99,102,241), .1)}\n"}],"routeData":{"route":"/workspace/settings/project-template-milestones","isIndex":false,"type":"page","pattern":"^\\/workspace\\/settings\\/project-template-milestones\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"settings","dynamic":false,"spread":false}],[{"content":"project-template-milestones","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/settings/project-template-milestones.astro","pathname":"/workspace/settings/project-template-milestones","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"},{"type":"inline","content":"#sidebar[data-astro-cid-tbc4dkbt]{width:240px;transition:width .25s cubic-bezier(.4,0,.2,1);overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed{width:64px}#workspace-switcher-menu[data-astro-cid-tbc4dkbt]{position:fixed}.main-expanded[data-astro-cid-tbc4dkbt]{margin-left:240px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:64px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}@media (width<=1023px){.main-expanded[data-astro-cid-tbc4dkbt],.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:0}}.sb-nav-item[data-astro-cid-tbc4dkbt]{height:40px;padding:0 6px}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]{justify-content:center;padding:0}.sb-label[data-astro-cid-tbc4dkbt]{white-space:nowrap;transition:opacity .2s,width .2s}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-label[data-astro-cid-tbc4dkbt]{opacity:0;pointer-events:none;width:0;position:absolute;overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expanded[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]{display:flex!important}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapsed[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:none}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:block}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:none}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:block}.sb-tooltip[data-astro-cid-tbc4dkbt]{background:var(--color-surface-elevated,#1e1e2e);border:1px solid var(--color-border,#333);white-space:nowrap;z-index:100;pointer-events:none;border-radius:8px;margin-left:12px;padding:6px 12px;font-size:12px;font-weight:500;display:none;position:absolute;top:50%;left:100%;transform:translateY(-50%);box-shadow:0 4px 12px #0000004d}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt],#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt]{display:block}.sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-icon[data-astro-cid-tbc4dkbt]{background:var(--color-surface-card,#ffffff0d)}.sb-nav-item[data-astro-cid-tbc4dkbt].text-primary .sb-icon[data-astro-cid-tbc4dkbt]{background:rgba(var(--color-primary-rgb,99,102,241), .1)}\n"}],"routeData":{"route":"/workspace/settings/project-template-validation","isIndex":false,"type":"page","pattern":"^\\/workspace\\/settings\\/project-template-validation\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"settings","dynamic":false,"spread":false}],[{"content":"project-template-validation","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/settings/project-template-validation.astro","pathname":"/workspace/settings/project-template-validation","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"},{"type":"inline","content":"#sidebar[data-astro-cid-tbc4dkbt]{width:240px;transition:width .25s cubic-bezier(.4,0,.2,1);overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed{width:64px}#workspace-switcher-menu[data-astro-cid-tbc4dkbt]{position:fixed}.main-expanded[data-astro-cid-tbc4dkbt]{margin-left:240px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:64px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}@media (width<=1023px){.main-expanded[data-astro-cid-tbc4dkbt],.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:0}}.sb-nav-item[data-astro-cid-tbc4dkbt]{height:40px;padding:0 6px}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]{justify-content:center;padding:0}.sb-label[data-astro-cid-tbc4dkbt]{white-space:nowrap;transition:opacity .2s,width .2s}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-label[data-astro-cid-tbc4dkbt]{opacity:0;pointer-events:none;width:0;position:absolute;overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expanded[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]{display:flex!important}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapsed[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:none}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:block}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:none}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:block}.sb-tooltip[data-astro-cid-tbc4dkbt]{background:var(--color-surface-elevated,#1e1e2e);border:1px solid var(--color-border,#333);white-space:nowrap;z-index:100;pointer-events:none;border-radius:8px;margin-left:12px;padding:6px 12px;font-size:12px;font-weight:500;display:none;position:absolute;top:50%;left:100%;transform:translateY(-50%);box-shadow:0 4px 12px #0000004d}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt],#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt]{display:block}.sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-icon[data-astro-cid-tbc4dkbt]{background:var(--color-surface-card,#ffffff0d)}.sb-nav-item[data-astro-cid-tbc4dkbt].text-primary .sb-icon[data-astro-cid-tbc4dkbt]{background:rgba(var(--color-primary-rgb,99,102,241), .1)}\n"}],"routeData":{"route":"/workspace/settings/project-template-versions","isIndex":false,"type":"page","pattern":"^\\/workspace\\/settings\\/project-template-versions\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"settings","dynamic":false,"spread":false}],[{"content":"project-template-versions","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/settings/project-template-versions.astro","pathname":"/workspace/settings/project-template-versions","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"},{"type":"inline","content":"#sidebar[data-astro-cid-tbc4dkbt]{width:240px;transition:width .25s cubic-bezier(.4,0,.2,1);overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed{width:64px}#workspace-switcher-menu[data-astro-cid-tbc4dkbt]{position:fixed}.main-expanded[data-astro-cid-tbc4dkbt]{margin-left:240px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:64px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}@media (width<=1023px){.main-expanded[data-astro-cid-tbc4dkbt],.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:0}}.sb-nav-item[data-astro-cid-tbc4dkbt]{height:40px;padding:0 6px}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]{justify-content:center;padding:0}.sb-label[data-astro-cid-tbc4dkbt]{white-space:nowrap;transition:opacity .2s,width .2s}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-label[data-astro-cid-tbc4dkbt]{opacity:0;pointer-events:none;width:0;position:absolute;overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expanded[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]{display:flex!important}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapsed[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:none}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:block}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:none}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:block}.sb-tooltip[data-astro-cid-tbc4dkbt]{background:var(--color-surface-elevated,#1e1e2e);border:1px solid var(--color-border,#333);white-space:nowrap;z-index:100;pointer-events:none;border-radius:8px;margin-left:12px;padding:6px 12px;font-size:12px;font-weight:500;display:none;position:absolute;top:50%;left:100%;transform:translateY(-50%);box-shadow:0 4px 12px #0000004d}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt],#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt]{display:block}.sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-icon[data-astro-cid-tbc4dkbt]{background:var(--color-surface-card,#ffffff0d)}.sb-nav-item[data-astro-cid-tbc4dkbt].text-primary .sb-icon[data-astro-cid-tbc4dkbt]{background:rgba(var(--color-primary-rgb,99,102,241), .1)}\n"}],"routeData":{"route":"/workspace/settings/project-templates","isIndex":false,"type":"page","pattern":"^\\/workspace\\/settings\\/project-templates\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"settings","dynamic":false,"spread":false}],[{"content":"project-templates","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/settings/project-templates.astro","pathname":"/workspace/settings/project-templates","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"},{"type":"inline","content":"#sidebar[data-astro-cid-tbc4dkbt]{width:240px;transition:width .25s cubic-bezier(.4,0,.2,1);overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed{width:64px}#workspace-switcher-menu[data-astro-cid-tbc4dkbt]{position:fixed}.main-expanded[data-astro-cid-tbc4dkbt]{margin-left:240px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:64px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}@media (width<=1023px){.main-expanded[data-astro-cid-tbc4dkbt],.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:0}}.sb-nav-item[data-astro-cid-tbc4dkbt]{height:40px;padding:0 6px}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]{justify-content:center;padding:0}.sb-label[data-astro-cid-tbc4dkbt]{white-space:nowrap;transition:opacity .2s,width .2s}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-label[data-astro-cid-tbc4dkbt]{opacity:0;pointer-events:none;width:0;position:absolute;overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expanded[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]{display:flex!important}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapsed[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:none}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:block}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:none}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:block}.sb-tooltip[data-astro-cid-tbc4dkbt]{background:var(--color-surface-elevated,#1e1e2e);border:1px solid var(--color-border,#333);white-space:nowrap;z-index:100;pointer-events:none;border-radius:8px;margin-left:12px;padding:6px 12px;font-size:12px;font-weight:500;display:none;position:absolute;top:50%;left:100%;transform:translateY(-50%);box-shadow:0 4px 12px #0000004d}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt],#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt]{display:block}.sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-icon[data-astro-cid-tbc4dkbt]{background:var(--color-surface-card,#ffffff0d)}.sb-nav-item[data-astro-cid-tbc4dkbt].text-primary .sb-icon[data-astro-cid-tbc4dkbt]{background:rgba(var(--color-primary-rgb,99,102,241), .1)}\n"}],"routeData":{"route":"/workspace/settings/rfq-project-mapping","isIndex":false,"type":"page","pattern":"^\\/workspace\\/settings\\/rfq-project-mapping\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"settings","dynamic":false,"spread":false}],[{"content":"rfq-project-mapping","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/settings/rfq-project-mapping.astro","pathname":"/workspace/settings/rfq-project-mapping","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"},{"type":"inline","content":"#sidebar[data-astro-cid-tbc4dkbt]{width:240px;transition:width .25s cubic-bezier(.4,0,.2,1);overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed{width:64px}#workspace-switcher-menu[data-astro-cid-tbc4dkbt]{position:fixed}.main-expanded[data-astro-cid-tbc4dkbt]{margin-left:240px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:64px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}@media (width<=1023px){.main-expanded[data-astro-cid-tbc4dkbt],.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:0}}.sb-nav-item[data-astro-cid-tbc4dkbt]{height:40px;padding:0 6px}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]{justify-content:center;padding:0}.sb-label[data-astro-cid-tbc4dkbt]{white-space:nowrap;transition:opacity .2s,width .2s}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-label[data-astro-cid-tbc4dkbt]{opacity:0;pointer-events:none;width:0;position:absolute;overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expanded[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]{display:flex!important}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapsed[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:none}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:block}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:none}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:block}.sb-tooltip[data-astro-cid-tbc4dkbt]{background:var(--color-surface-elevated,#1e1e2e);border:1px solid var(--color-border,#333);white-space:nowrap;z-index:100;pointer-events:none;border-radius:8px;margin-left:12px;padding:6px 12px;font-size:12px;font-weight:500;display:none;position:absolute;top:50%;left:100%;transform:translateY(-50%);box-shadow:0 4px 12px #0000004d}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt],#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt]{display:block}.sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-icon[data-astro-cid-tbc4dkbt]{background:var(--color-surface-card,#ffffff0d)}.sb-nav-item[data-astro-cid-tbc4dkbt].text-primary .sb-icon[data-astro-cid-tbc4dkbt]{background:rgba(var(--color-primary-rgb,99,102,241), .1)}\n"}],"routeData":{"route":"/workspace/settings/team","isIndex":false,"type":"page","pattern":"^\\/workspace\\/settings\\/team\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"settings","dynamic":false,"spread":false}],[{"content":"team","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/settings/team.astro","pathname":"/workspace/settings/team","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"},{"type":"inline","content":"#sidebar[data-astro-cid-tbc4dkbt]{width:240px;transition:width .25s cubic-bezier(.4,0,.2,1);overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed{width:64px}#workspace-switcher-menu[data-astro-cid-tbc4dkbt]{position:fixed}.main-expanded[data-astro-cid-tbc4dkbt]{margin-left:240px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:64px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}@media (width<=1023px){.main-expanded[data-astro-cid-tbc4dkbt],.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:0}}.sb-nav-item[data-astro-cid-tbc4dkbt]{height:40px;padding:0 6px}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]{justify-content:center;padding:0}.sb-label[data-astro-cid-tbc4dkbt]{white-space:nowrap;transition:opacity .2s,width .2s}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-label[data-astro-cid-tbc4dkbt]{opacity:0;pointer-events:none;width:0;position:absolute;overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expanded[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]{display:flex!important}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapsed[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:none}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:block}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:none}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:block}.sb-tooltip[data-astro-cid-tbc4dkbt]{background:var(--color-surface-elevated,#1e1e2e);border:1px solid var(--color-border,#333);white-space:nowrap;z-index:100;pointer-events:none;border-radius:8px;margin-left:12px;padding:6px 12px;font-size:12px;font-weight:500;display:none;position:absolute;top:50%;left:100%;transform:translateY(-50%);box-shadow:0 4px 12px #0000004d}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt],#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt]{display:block}.sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-icon[data-astro-cid-tbc4dkbt]{background:var(--color-surface-card,#ffffff0d)}.sb-nav-item[data-astro-cid-tbc4dkbt].text-primary .sb-icon[data-astro-cid-tbc4dkbt]{background:rgba(var(--color-primary-rgb,99,102,241), .1)}\n"}],"routeData":{"route":"/workspace/settings/templates","isIndex":false,"type":"page","pattern":"^\\/workspace\\/settings\\/templates\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"settings","dynamic":false,"spread":false}],[{"content":"templates","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/settings/templates.astro","pathname":"/workspace/settings/templates","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"},{"type":"inline","content":"#sidebar[data-astro-cid-tbc4dkbt]{width:240px;transition:width .25s cubic-bezier(.4,0,.2,1);overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed{width:64px}#workspace-switcher-menu[data-astro-cid-tbc4dkbt]{position:fixed}.main-expanded[data-astro-cid-tbc4dkbt]{margin-left:240px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:64px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}@media (width<=1023px){.main-expanded[data-astro-cid-tbc4dkbt],.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:0}}.sb-nav-item[data-astro-cid-tbc4dkbt]{height:40px;padding:0 6px}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]{justify-content:center;padding:0}.sb-label[data-astro-cid-tbc4dkbt]{white-space:nowrap;transition:opacity .2s,width .2s}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-label[data-astro-cid-tbc4dkbt]{opacity:0;pointer-events:none;width:0;position:absolute;overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expanded[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]{display:flex!important}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapsed[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:none}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:block}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:none}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:block}.sb-tooltip[data-astro-cid-tbc4dkbt]{background:var(--color-surface-elevated,#1e1e2e);border:1px solid var(--color-border,#333);white-space:nowrap;z-index:100;pointer-events:none;border-radius:8px;margin-left:12px;padding:6px 12px;font-size:12px;font-weight:500;display:none;position:absolute;top:50%;left:100%;transform:translateY(-50%);box-shadow:0 4px 12px #0000004d}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt],#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt]{display:block}.sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-icon[data-astro-cid-tbc4dkbt]{background:var(--color-surface-card,#ffffff0d)}.sb-nav-item[data-astro-cid-tbc4dkbt].text-primary .sb-icon[data-astro-cid-tbc4dkbt]{background:rgba(var(--color-primary-rgb,99,102,241), .1)}\n"}],"routeData":{"route":"/workspace/settings/workflow-templates","isIndex":false,"type":"page","pattern":"^\\/workspace\\/settings\\/workflow-templates\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"settings","dynamic":false,"spread":false}],[{"content":"workflow-templates","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/settings/workflow-templates.astro","pathname":"/workspace/settings/workflow-templates","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"},{"type":"inline","content":"#sidebar[data-astro-cid-tbc4dkbt]{width:240px;transition:width .25s cubic-bezier(.4,0,.2,1);overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed{width:64px}#workspace-switcher-menu[data-astro-cid-tbc4dkbt]{position:fixed}.main-expanded[data-astro-cid-tbc4dkbt]{margin-left:240px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:64px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}@media (width<=1023px){.main-expanded[data-astro-cid-tbc4dkbt],.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:0}}.sb-nav-item[data-astro-cid-tbc4dkbt]{height:40px;padding:0 6px}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]{justify-content:center;padding:0}.sb-label[data-astro-cid-tbc4dkbt]{white-space:nowrap;transition:opacity .2s,width .2s}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-label[data-astro-cid-tbc4dkbt]{opacity:0;pointer-events:none;width:0;position:absolute;overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expanded[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]{display:flex!important}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapsed[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:none}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:block}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:none}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:block}.sb-tooltip[data-astro-cid-tbc4dkbt]{background:var(--color-surface-elevated,#1e1e2e);border:1px solid var(--color-border,#333);white-space:nowrap;z-index:100;pointer-events:none;border-radius:8px;margin-left:12px;padding:6px 12px;font-size:12px;font-weight:500;display:none;position:absolute;top:50%;left:100%;transform:translateY(-50%);box-shadow:0 4px 12px #0000004d}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt],#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt]{display:block}.sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-icon[data-astro-cid-tbc4dkbt]{background:var(--color-surface-card,#ffffff0d)}.sb-nav-item[data-astro-cid-tbc4dkbt].text-primary .sb-icon[data-astro-cid-tbc4dkbt]{background:rgba(var(--color-primary-rgb,99,102,241), .1)}\n"}],"routeData":{"route":"/workspace/settings","isIndex":true,"type":"page","pattern":"^\\/workspace\\/settings\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"settings","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/settings/index.astro","pathname":"/workspace/settings","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"}],"routeData":{"route":"/workspace/signup","isIndex":true,"type":"page","pattern":"^\\/workspace\\/signup\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"signup","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/signup/index.astro","pathname":"/workspace/signup","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"},{"type":"inline","content":"#sidebar[data-astro-cid-tbc4dkbt]{width:240px;transition:width .25s cubic-bezier(.4,0,.2,1);overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed{width:64px}#workspace-switcher-menu[data-astro-cid-tbc4dkbt]{position:fixed}.main-expanded[data-astro-cid-tbc4dkbt]{margin-left:240px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:64px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}@media (width<=1023px){.main-expanded[data-astro-cid-tbc4dkbt],.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:0}}.sb-nav-item[data-astro-cid-tbc4dkbt]{height:40px;padding:0 6px}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]{justify-content:center;padding:0}.sb-label[data-astro-cid-tbc4dkbt]{white-space:nowrap;transition:opacity .2s,width .2s}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-label[data-astro-cid-tbc4dkbt]{opacity:0;pointer-events:none;width:0;position:absolute;overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expanded[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]{display:flex!important}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapsed[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:none}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:block}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:none}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:block}.sb-tooltip[data-astro-cid-tbc4dkbt]{background:var(--color-surface-elevated,#1e1e2e);border:1px solid var(--color-border,#333);white-space:nowrap;z-index:100;pointer-events:none;border-radius:8px;margin-left:12px;padding:6px 12px;font-size:12px;font-weight:500;display:none;position:absolute;top:50%;left:100%;transform:translateY(-50%);box-shadow:0 4px 12px #0000004d}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt],#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt]{display:block}.sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-icon[data-astro-cid-tbc4dkbt]{background:var(--color-surface-card,#ffffff0d)}.sb-nav-item[data-astro-cid-tbc4dkbt].text-primary .sb-icon[data-astro-cid-tbc4dkbt]{background:rgba(var(--color-primary-rgb,99,102,241), .1)}\n"}],"routeData":{"route":"/workspace/tasks","isIndex":true,"type":"page","pattern":"^\\/workspace\\/tasks\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}],[{"content":"tasks","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/tasks/index.astro","pathname":"/workspace/tasks","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[{"type":"external","src":"_astro/global.EB13r6SA.css"},{"type":"inline","content":"#sidebar[data-astro-cid-tbc4dkbt]{width:240px;transition:width .25s cubic-bezier(.4,0,.2,1);overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed{width:64px}#workspace-switcher-menu[data-astro-cid-tbc4dkbt]{position:fixed}.main-expanded[data-astro-cid-tbc4dkbt]{margin-left:240px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:64px;transition:margin-left .25s cubic-bezier(.4,0,.2,1)}@media (width<=1023px){.main-expanded[data-astro-cid-tbc4dkbt],.main-collapsed[data-astro-cid-tbc4dkbt]{margin-left:0}}.sb-nav-item[data-astro-cid-tbc4dkbt]{height:40px;padding:0 6px}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]{justify-content:center;padding:0}.sb-label[data-astro-cid-tbc4dkbt]{white-space:nowrap;transition:opacity .2s,width .2s}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-label[data-astro-cid-tbc4dkbt]{opacity:0;pointer-events:none;width:0;position:absolute;overflow:hidden}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expanded[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]{display:flex!important}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapsed[data-astro-cid-tbc4dkbt]{display:none!important}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:none}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:block}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-expand-icon[data-astro-cid-tbc4dkbt]{display:none}.sidebar-expanded[data-astro-cid-tbc4dkbt] .sb-collapse-icon[data-astro-cid-tbc4dkbt]{display:block}.sb-tooltip[data-astro-cid-tbc4dkbt]{background:var(--color-surface-elevated,#1e1e2e);border:1px solid var(--color-border,#333);white-space:nowrap;z-index:100;pointer-events:none;border-radius:8px;margin-left:12px;padding:6px 12px;font-size:12px;font-weight:500;display:none;position:absolute;top:50%;left:100%;transform:translateY(-50%);box-shadow:0 4px 12px #0000004d}#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt],#sidebar[data-astro-cid-tbc4dkbt].sidebar-collapsed .sb-collapsed[data-astro-cid-tbc4dkbt]:hover .sb-tooltip[data-astro-cid-tbc4dkbt]{display:block}.sb-nav-item[data-astro-cid-tbc4dkbt]:hover .sb-icon[data-astro-cid-tbc4dkbt]{background:var(--color-surface-card,#ffffff0d)}.sb-nav-item[data-astro-cid-tbc4dkbt].text-primary .sb-icon[data-astro-cid-tbc4dkbt]{background:rgba(var(--color-primary-rgb,99,102,241), .1)}\n"}],"routeData":{"route":"/workspace","isIndex":true,"type":"page","pattern":"^\\/workspace\\/$","segments":[[{"content":"workspace","dynamic":false,"spread":false}]],"params":[],"component":"src/pages/workspace/index.astro","pathname":"/workspace","prerender":false,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}},{"file":"","links":[],"scripts":[],"styles":[],"routeData":{"route":"/","isIndex":true,"type":"page","pattern":"^\\/$","segments":[],"params":[],"component":"src/pages/index.astro","pathname":"/","prerender":true,"fallbackRoutes":[],"distURL":[],"origin":"project","_meta":{"trailingSlash":"always"}}}],"serverLike":true,"middlewareMode":"classic","site":"https://mfgcal.com","base":"/","trailingSlash":"always","compressHTML":"jsx","componentMetadata":[["C:/Sheet Metal Calculator/src/pages/403.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/404.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/500.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/about-us.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/bend-allowance-calculator.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/blanks-per-sheet-calculator.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/bom-cost-calculator.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/coil-calculator.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/coil-id-calculator.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/coil-length-calculator.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/coil-od-calculator.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/coil-thickness-calculator.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/coil-weight-calculator.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/coil-width-calculator.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/contact-us.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/cycle-time-calculator.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/die-clearance-calculator.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/flat-pattern-calculator.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/index.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/maintenance.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/material-cost-calculator.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/press-tonnage-calculator.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/privacy-policy.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/rfq-tracker.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/sheet-metal-calculator.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/springback-calculator.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/steel-weight-calculator.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/terms-and-conditions.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/403.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/analytics/index.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/approvals/index.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/calculations/[id]/index.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/calculations/index.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/customers/[id]/index.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/customers/compare.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/customers/index.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/customers/intelligence.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/documents/index.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/index.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/join.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/my-work/index.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/projects/[id]/activities/[activityId]/index.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/projects/[id]/chat/index.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/projects/[id]/index.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/projects/index.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/projects/new.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/queue/index.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/reports/index.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/rfqs/[id]/costing/[sheetId].astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/rfqs/[id]/costing/index.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/rfqs/[id]/index.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/rfqs/[id]/quotations.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/rfqs/costing-audit.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/rfqs/index.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/rfqs/new.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/rfqs/pipeline.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/rfqs/reviews.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/search/index.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/settings/audit-logs.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/settings/calendars/[id].astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/settings/calendars/[id]/exceptions/index.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/settings/calendars/index.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/settings/departments.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/settings/index.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/settings/project-template-milestones.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/settings/project-template-validation.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/settings/project-template-versions.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/settings/project-templates.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/settings/rfq-project-mapping.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/settings/team.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/settings/templates.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/settings/workflow-templates.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/tasks/index.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/auth/callback.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/demo-tour.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/login/index.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/invite/accept/index.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/reset-password/index.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/signup/index.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/onboarding/index.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/forgot-password/index.astro",{"propagation":"none","containsHead":true}],["C:/Sheet Metal Calculator/src/pages/workspace/queue-test.astro",{"propagation":"none","containsHead":true}]],"renderers":[],"clientDirectives":[["idle","(()=>{var l=(n,t)=>{let i=async()=>{await(await n())()},e=typeof t.value==\"object\"?t.value:void 0,s={timeout:e==null?void 0:e.timeout};\"requestIdleCallback\"in window?window.requestIdleCallback(i,s):setTimeout(i,s.timeout||200)};(self.Astro||(self.Astro={})).idle=l;window.dispatchEvent(new Event(\"astro:idle\"));})();"],["load","(()=>{var e=async t=>{await(await t())()};(self.Astro||(self.Astro={})).load=e;window.dispatchEvent(new Event(\"astro:load\"));})();"],["media","(()=>{var n=(a,t)=>{let i=async()=>{await(await a())()};if(t.value){let e=matchMedia(t.value);e.matches?i():e.addEventListener(\"change\",i,{once:!0})}};(self.Astro||(self.Astro={})).media=n;window.dispatchEvent(new Event(\"astro:media\"));})();"],["only","(()=>{var e=async t=>{await(await t())()};(self.Astro||(self.Astro={})).only=e;window.dispatchEvent(new Event(\"astro:only\"));})();"],["visible","(()=>{var a=(s,i,o)=>{let r=async()=>{await(await s())()},t=typeof i.value==\"object\"?i.value:void 0,c={rootMargin:t==null?void 0:t.rootMargin},n=new IntersectionObserver(e=>{for(let l of e)if(l.isIntersecting){n.disconnect(),r();break}},c);for(let e of o.children)n.observe(e)};(self.Astro||(self.Astro={})).visible=a;window.dispatchEvent(new Event(\"astro:visible\"));})();"]],"entryModules":{"virtual:cloudflare/worker-entry":"entry.mjs","\u0000virtual:astro:page:src/pages/403@_@astro":"chunks/403_BeDI3qEh.mjs","\u0000virtual:astro:page:src/pages/404@_@astro":"chunks/404_CT009S_4.mjs","\u0000virtual:astro:page:src/pages/500@_@astro":"chunks/500_B8N5Tc7M.mjs","\u0000virtual:astro:middleware":"virtual_astro_middleware.mjs","\u0000virtual:astro:server-island-manifest":"chunks/_virtual_astro_server-island-manifest_q0HM18kM.mjs","\u0000virtual:astro:session-driver":"chunks/_virtual_astro_session-driver_TyipGO2P.mjs","\u0000virtual:astro:page:src/pages/about-us@_@astro":"chunks/about-us_6GKHRUEl.mjs","\u0000virtual:astro:page:src/pages/bend-allowance-calculator@_@astro":"chunks/bend-allowance-calculator_BHsKHnTE.mjs","\u0000virtual:astro:page:src/pages/blanks-per-sheet-calculator@_@astro":"chunks/blanks-per-sheet-calculator_BtV-pyiz.mjs","\u0000virtual:astro:page:src/pages/bom-cost-calculator@_@astro":"chunks/bom-cost-calculator_DKaSYxUc.mjs","\u0000virtual:astro:page:src/pages/coil-calculator@_@astro":"chunks/coil-calculator_CMbDwmLB.mjs","\u0000virtual:astro:page:src/pages/coil-id-calculator@_@astro":"chunks/coil-id-calculator_CSFVGDgJ.mjs","\u0000virtual:astro:page:src/pages/coil-length-calculator@_@astro":"chunks/coil-length-calculator_DxWOsQUT.mjs","\u0000virtual:astro:page:src/pages/coil-od-calculator@_@astro":"chunks/coil-od-calculator_ClsPehLA.mjs","\u0000virtual:astro:page:src/pages/coil-thickness-calculator@_@astro":"chunks/coil-thickness-calculator_Dl2bns0m.mjs","\u0000virtual:astro:page:src/pages/coil-weight-calculator@_@astro":"chunks/coil-weight-calculator_CGenMMuN.mjs","\u0000virtual:astro:page:src/pages/coil-width-calculator@_@astro":"chunks/coil-width-calculator_C0kUiaH1.mjs","\u0000virtual:astro:page:src/pages/contact-us@_@astro":"chunks/contact-us_BsEojr1l.mjs","\u0000virtual:astro:page:src/pages/cycle-time-calculator@_@astro":"chunks/cycle-time-calculator_7o0mZ_7u.mjs","\u0000virtual:astro:page:src/pages/die-clearance-calculator@_@astro":"chunks/die-clearance-calculator_BmEhuKg4.mjs","\u0000virtual:astro:page:src/pages/flat-pattern-calculator@_@astro":"chunks/flat-pattern-calculator_Dg3LRq1u.mjs","\u0000virtual:astro:page:src/pages/index@_@astro":"chunks/index_Ds01BclJ.mjs","\u0000virtual:astro:page:src/pages/maintenance@_@astro":"chunks/maintenance_Qta-lnIu.mjs","\u0000virtual:astro:page:src/pages/material-cost-calculator@_@astro":"chunks/material-cost-calculator_CHPLane2.mjs","\u0000virtual:astro:actions/noop-entrypoint":"chunks/noop-entrypoint_BYLrzUxc.mjs","\u0000virtual:astro:page:src/pages/press-tonnage-calculator@_@astro":"chunks/press-tonnage-calculator_CTzwtunN.mjs","\u0000virtual:astro:page:src/pages/privacy-policy@_@astro":"chunks/privacy-policy_CRl1kurs.mjs","\u0000virtual:astro:page:src/pages/rfq-tracker@_@astro":"chunks/rfq-tracker_BAqrh2El.mjs","\u0000virtual:astro:page:src/pages/sheet-metal-calculator@_@astro":"chunks/sheet-metal-calculator_5HwTwVLX.mjs","\u0000virtual:astro:page:src/pages/springback-calculator@_@astro":"chunks/springback-calculator_C-SjRw0c.mjs","C:/Sheet Metal Calculator/node_modules/@astrojs/cloudflare/dist/utils/static-image-collection.js":"chunks/static-image-collection_BsJ_g5QT.mjs","\u0000virtual:astro:page:src/pages/steel-weight-calculator@_@astro":"chunks/steel-weight-calculator_B9wsvEj2.mjs","\u0000virtual:astro:page:src/pages/terms-and-conditions@_@astro":"chunks/terms-and-conditions_Cx7SQM8q.mjs","\u0000virtual:astro:page:src/pages/workspace/403@_@astro":"chunks/403_D1PkbWIN.mjs","\u0000virtual:astro:page:src/pages/workspace/rfqs/[id]/attachments/[attachmentId]@_@ts":"chunks/_attachmentId__CXX5CLb6.mjs","\u0000virtual:astro:page:src/pages/workspace/rfqs/[id]/review-files/[fileId]@_@ts":"chunks/_fileId__nb5Zf-rr.mjs","\u0000virtual:astro:page:src/pages/workspace/settings/calendars/[id]@_@astro":"chunks/_id__Bc6FbQCr.mjs","\u0000virtual:astro:page:src/pages/workspace/rfqs/[id]/documents/[param]@_@ts":"chunks/_param__DO2MqKPT.mjs","\u0000virtual:astro:page:src/pages/workspace/rfqs/[id]/costing/[sheetId]@_@astro":"chunks/_sheetId__7Ha4P157.mjs","\u0000virtual:astro:page:src/pages/workspace/rfqs/[id]/documents/dept/[slug]@_@ts":"chunks/_slug__DtNVmc-i.mjs","\u0000virtual:astro:page:src/pages/workspace/access-request@_@ts":"chunks/access-request_CphHViZ7.mjs","C:/Sheet Metal Calculator/src/lib/project-instance/activity-approval-notification-service.ts":"chunks/activity-approval-notification-service_XvtEqNv7.mjs","\u0000virtual:astro:page:src/pages/workspace/api/activity-approvals@_@ts":"chunks/activity-approvals_BaqBGksT.mjs","\u0000virtual:astro:page:src/pages/workspace/api/activity-communications@_@ts":"chunks/activity-communications_BAtY3MwV.mjs","\u0000virtual:astro:page:src/pages/workspace/api/activity-evidence@_@ts":"chunks/activity-evidence_CpdmL_Rd.mjs","\u0000virtual:astro:page:src/pages/workspace/api/activity-formats@_@ts":"chunks/activity-formats_CcruQc7g.mjs","\u0000virtual:astro:page:src/pages/workspace/api/activity-planning@_@ts":"chunks/activity-planning_BfMepOL2.mjs","\u0000virtual:astro:page:src/pages/workspace/api/activity-workspace@_@ts":"chunks/activity-workspace_CKA45VlV.mjs","\u0000virtual:astro:page:src/pages/workspace/api/analytics@_@ts":"chunks/analytics_UnVwS9de.mjs","\u0000virtual:astro:page:src/pages/workspace/settings/audit-logs@_@astro":"chunks/audit-logs_BCQa6wvj.mjs","\u0000virtual:astro:page:src/pages/bom-cost-calculator-part2@_@astro":"chunks/bom-cost-calculator-part2_CRlXPtb2.mjs","\u0000virtual:astro:page:src/pages/bom-cost-calculator-part3@_@astro":"chunks/bom-cost-calculator-part3_BIz9weNY.mjs","\u0000virtual:astro:page:src/pages/workspace/api/calendars@_@ts":"chunks/calendars_BridSxhP.mjs","\u0000virtual:astro:page:src/pages/workspace/auth/callback@_@astro":"chunks/callback_CjBv5WCi.mjs","\u0000virtual:astro:page:src/pages/workspace/rfqs/[id]/documents/commercial-quotation@_@ts":"chunks/commercial-quotation_5eI0oaXs.mjs","\u0000virtual:astro:page:src/pages/workspace/customers/compare@_@astro":"chunks/compare_C4mbcp0h.mjs","C:/Sheet Metal Calculator/src/lib/project-instance/constraint-conflict-notification-service.ts":"chunks/constraint-conflict-notification-service_wDHtDYbI.mjs","\u0000virtual:astro:page:src/pages/workspace/rfqs/costing-audit@_@astro":"chunks/costing-audit_BBo8cQAG.mjs","\u0000virtual:astro:page:src/pages/workspace/api/costing@_@ts":"chunks/costing_tVPc4CeY.mjs","\u0000virtual:astro:page:src/pages/workspace/api/customer-intelligence@_@ts":"chunks/customer-intelligence_DDGRqRKH.mjs","\u0000virtual:astro:page:src/pages/workspace/rfqs/[id]/documents/customer-pricing-quote@_@ts":"chunks/customer-pricing-quote_C7CZoIkV.mjs","\u0000virtual:astro:page:src/pages/workspace/rfqs/[id]/documents/customer-pricing@_@ts":"chunks/customer-pricing_DjvPYi46.mjs","\u0000virtual:astro:page:src/pages/workspace/api/customer-search@_@ts":"chunks/customer-search_jlHyunOi.mjs","\u0000virtual:astro:page:src/pages/workspace/settings/customer-team-mapping@_@astro":"chunks/customer-team-mapping_sXC5HH4j.mjs","\u0000virtual:astro:page:src/pages/workspace/api/demo-seed@_@ts":"chunks/demo-seed_D-BMDVGq.mjs","\u0000virtual:astro:page:src/pages/workspace/demo-tour@_@astro":"chunks/demo-tour_OyVNXNsT.mjs","\u0000virtual:astro:page:src/pages/workspace/rfqs/[id]/documents/department-handoff@_@ts":"chunks/department-handoff_Dm2OzWx8.mjs","\u0000virtual:astro:page:src/pages/workspace/settings/departments@_@astro":"chunks/departments_IK2cHP1s.mjs","C:/Sheet Metal Calculator/src/lib/project-instance/dependency-ready-notification-service.ts":"chunks/dependency-ready-notification-service_DkTUepcc.mjs","\u0000virtual:astro:page:src/pages/workspace/api/documents@_@ts":"chunks/documents_Bl2GI86Y.mjs","\u0000virtual:astro:page:src/pages/workspace/rfqs/[id]/documents@_@ts":"chunks/documents_sH6juOcv.mjs","\u0000virtual:astro:page:src/pages/workspace/rfqs/[id]/documents/download-all@_@ts":"chunks/download-all_DXEpM3oD.mjs","\u0000virtual:astro:page:src/pages/workspace/api/full-seed@_@ts":"chunks/full-seed_COIt6mtb.mjs","\u0000virtual:astro:page:src/pages/workspace/auth/google@_@ts":"chunks/google_C8YZewfm.mjs","\u0000virtual:astro:page:node_modules/@astrojs/cloudflare/dist/entrypoints/image-passthrough-endpoint@_@js":"chunks/image-passthrough-endpoint_C0IXVIn_.mjs","C:/Sheet Metal Calculator/node_modules/@astrojs/cloudflare/dist/entrypoints/image-service-workerd.js":"chunks/image-service-workerd_BLF-Rwku.mjs","C:/Sheet Metal Calculator/src/lib/timeplan-import/import-execution-service.ts":"chunks/import-execution-service_Bc4nnZoT.mjs","C:/Sheet Metal Calculator/src/lib/timeplan-import/import-preview-engine.ts":"chunks/import-preview-engine_yr6nPONk.mjs","C:/Sheet Metal Calculator/src/lib/timeplan-import/import-transformation-engine.ts":"chunks/import-transformation-engine_CbgnSErB.mjs","C:/Sheet Metal Calculator/src/lib/timeplan-import/import-validation-engine.ts":"chunks/import-validation-engine_Do3Qr-2H.mjs","\u0000virtual:astro:page:src/pages/workspace/settings/calendars/[id]/exceptions/index@_@astro":"chunks/index_B1MDZfQ6.mjs","\u0000virtual:astro:page:src/pages/workspace/rfqs/[id]/costing/index@_@astro":"chunks/index_B4EOE2xM2.mjs","\u0000virtual:astro:page:src/pages/workspace/login/index@_@astro":"chunks/index_B4SVxU70.mjs","\u0000virtual:astro:page:src/pages/workspace/invite/accept/index@_@astro":"chunks/index_B9VcXegJ.mjs","\u0000virtual:astro:page:src/pages/workspace/projects/[id]/index@_@astro":"chunks/index_BFQOzrlq.mjs","\u0000virtual:astro:page:src/pages/workspace/reset-password/index@_@astro":"chunks/index_BJ83s4_b.mjs","\u0000virtual:astro:page:src/pages/workspace/projects/[id]/activities/[activityId]/index@_@astro":"chunks/index_BM6UFO5k.mjs","\u0000virtual:astro:page:src/pages/workspace/rfqs/[id]/index@_@astro":"chunks/index_BTvsFIof.mjs","\u0000virtual:astro:page:src/pages/workspace/signup/index@_@astro":"chunks/index_BetNBaJU.mjs","\u0000virtual:astro:page:src/pages/workspace/search/index@_@astro":"chunks/index_BjvoARWI.mjs","\u0000virtual:astro:page:src/pages/workspace/calculations/[id]/index@_@astro":"chunks/index_BpsfqZOk.mjs","\u0000virtual:astro:page:src/pages/workspace/settings/calendars/index@_@astro":"chunks/index_C9YsZkDx.mjs","\u0000virtual:astro:page:src/pages/workspace/settings/index@_@astro":"chunks/index_CCzj7FVC.mjs","\u0000virtual:astro:page:src/pages/workspace/projects/[id]/chat/index@_@astro":"chunks/index_CW8qj5Xh.mjs","\u0000virtual:astro:page:src/pages/workspace/rfqs/index@_@astro":"chunks/index_CWZB1zCQ.mjs","\u0000virtual:astro:page:src/pages/workspace/queue/index@_@astro":"chunks/index_CbBrY9VT2.mjs","\u0000virtual:astro:page:src/pages/workspace/my-work/index@_@astro":"chunks/index_Ciy3rGfF.mjs","\u0000virtual:astro:page:src/pages/workspace/logout/index@_@astro":"chunks/index_CmDczsqP.mjs","\u0000virtual:astro:page:src/pages/workspace/analytics/index@_@astro":"chunks/index_CpJqPS9L.mjs","\u0000virtual:astro:page:src/pages/workspace/reports/index@_@astro":"chunks/index_CtUy-krm.mjs","\u0000virtual:astro:page:src/pages/workspace/customers/[id]/index@_@astro":"chunks/index_CwrSFZph.mjs","\u0000virtual:astro:page:src/pages/workspace/tasks/index@_@astro":"chunks/index_DQHpU82P.mjs","\u0000virtual:astro:page:src/pages/workspace/customers/index@_@astro":"chunks/index_Dm3RyZzB.mjs","\u0000virtual:astro:page:src/pages/workspace/index@_@astro":"chunks/index_E3p63n-2.mjs","\u0000virtual:astro:page:src/pages/workspace/onboarding/index@_@astro":"chunks/index_PduFinxH.mjs","\u0000virtual:astro:page:src/pages/workspace/calculations/index@_@astro":"chunks/index_hjzw1vB2.mjs","\u0000virtual:astro:page:src/pages/workspace/documents/index@_@astro":"chunks/index_k7rj_omH.mjs","\u0000virtual:astro:page:src/pages/workspace/forgot-password/index@_@astro":"chunks/index_mIrxGyUC.mjs","\u0000virtual:astro:page:src/pages/workspace/projects/index@_@astro":"chunks/index_sr1SWrIW2.mjs","\u0000virtual:astro:page:src/pages/workspace/approvals/index@_@astro":"chunks/index_tXVwAyV6.mjs","\u0000virtual:astro:page:src/pages/workspace/customers/intelligence@_@astro":"chunks/intelligence_BsbGY9uo.mjs","\u0000virtual:astro:page:src/pages/workspace/invitations@_@ts":"chunks/invitations_OTAVIHpq.mjs","\u0000virtual:astro:page:src/pages/workspace/join@_@astro":"chunks/join_C0jA4NcP.mjs","\u0000virtual:astro:page:src/pages/workspace/rfqs/[id]/documents/management-review@_@ts":"chunks/management-review_BH-Ehr5W.mjs","\u0000virtual:astro:page:src/pages/workspace/rfqs/[id]/documents/material-review@_@ts":"chunks/material-review_BUnn5VxJ.mjs","\u0000virtual:astro:page:src/pages/workspace/rfqs/[id]/documents/mfg-review@_@ts":"chunks/mfg-review_UZDYiDyJ.mjs","\u0000virtual:astro:page:src/pages/workspace/api/milestone-readiness-integration@_@ts":"chunks/milestone-readiness-integration_ffBjU9fG.mjs","\u0000virtual:astro:page:src/pages/workspace/api/milestone-readiness-requirements@_@ts":"chunks/milestone-readiness-requirements_BaOiHpIR.mjs","\u0000virtual:astro:page:src/pages/workspace/api/milestone-readiness-rules@_@ts":"chunks/milestone-readiness-rules_CpfGOq89.mjs","\u0000virtual:astro:page:src/pages/workspace/api/milestone-readiness@_@ts":"chunks/milestone-readiness_CBKueXWc.mjs","\u0000virtual:astro:page:src/pages/workspace/api/my-work-commercial@_@ts":"chunks/my-work-commercial_BRHByBG6.mjs","\u0000virtual:astro:page:src/pages/workspace/api/my-work-driver@_@ts":"chunks/my-work-driver_ChsBrZXa.mjs","\u0000virtual:astro:page:src/pages/workspace/api/my-work-management-portfolio@_@ts":"chunks/my-work-management-portfolio_DJEldEeR.mjs","\u0000virtual:astro:page:src/pages/workspace/api/my-work-management@_@ts":"chunks/my-work-management_-4otgZJn.mjs","\u0000virtual:astro:page:src/pages/workspace/api/my-work-pending-execution@_@ts":"chunks/my-work-pending-execution_DarQd4DN.mjs","\u0000virtual:astro:page:src/pages/workspace/api/my-work-portfolio@_@ts":"chunks/my-work-portfolio_BCGbHjPA.mjs","\u0000virtual:astro:page:src/pages/workspace/api/my-work-reviewer@_@ts":"chunks/my-work-reviewer_CKsMYxHF.mjs","\u0000virtual:astro:page:src/pages/workspace/api/my-work@_@ts":"chunks/my-work_EQKEnW8H.mjs","\u0000virtual:astro:page:src/pages/workspace/rfqs/new@_@astro":"chunks/new_Do8gf92J.mjs","\u0000virtual:astro:page:src/pages/workspace/projects/new@_@astro":"chunks/new_mFttvqcv.mjs","\u0000virtual:astro:page:src/pages/workspace/api/notifications-dispatch@_@ts":"chunks/notifications-dispatch_DiKWb62Y.mjs","\u0000virtual:astro:page:src/pages/workspace/notifications@_@ts":"chunks/notifications_C_sj65o8.mjs","\u0000virtual:astro:page:src/pages/workspace/rfqs/[id]/documents/pd-consolidation@_@ts":"chunks/pd-consolidation_P8X90ub1.mjs","\u0000virtual:astro:page:src/pages/workspace/rfqs/pipeline@_@astro":"chunks/pipeline_DdVu8IFE.mjs","\u0000virtual:astro:page:src/pages/workspace/api/project-activities@_@ts":"chunks/project-activities_CtTnqlZR.mjs","\u0000virtual:astro:page:src/pages/workspace/api/project-chat@_@ts":"chunks/project-chat_DSeveZ_q.mjs","\u0000virtual:astro:page:src/pages/workspace/api/project-detail@_@ts":"chunks/project-detail_E1PQropd.mjs","\u0000virtual:astro:page:src/pages/workspace/api/project-documents@_@ts":"chunks/project-documents_aFdmd4_0.mjs","C:/Sheet Metal Calculator/src/lib/project-instance/project-instance-validator.ts":"chunks/project-instance-validator_UvX6nDOz.mjs","\u0000virtual:astro:page:src/pages/workspace/api/project-instances@_@ts":"chunks/project-instances_WZ3rrAc-.mjs","\u0000virtual:astro:page:src/pages/workspace/api/project-report-export@_@ts":"chunks/project-report-export_CK15mdr6.mjs","\u0000virtual:astro:page:src/pages/workspace/api/project-risk@_@ts":"chunks/project-risk_C2wtNjZo.mjs","\u0000virtual:astro:page:src/pages/workspace/api/project-scheduling@_@ts":"chunks/project-scheduling_D16sjBL0.mjs","\u0000virtual:astro:page:src/pages/workspace/api/project-status-detail@_@ts":"chunks/project-status-detail_DZq2c_JQ.mjs","\u0000virtual:astro:page:src/pages/workspace/settings/project-team-mapping@_@astro":"chunks/project-team-mapping_0q23ecOx.mjs","\u0000virtual:astro:page:src/pages/workspace/api/project-team@_@ts":"chunks/project-team_xLk3Y9f4.mjs","\u0000virtual:astro:page:src/pages/workspace/api/project-template-mappings@_@ts":"chunks/project-template-mappings_HRXBbrld.mjs","\u0000virtual:astro:page:src/pages/workspace/api/project-template-milestones@_@ts":"chunks/project-template-milestones_CJNT8WgN.mjs","\u0000virtual:astro:page:src/pages/workspace/settings/project-template-milestones@_@astro":"chunks/project-template-milestones_D1Idfqrj.mjs","\u0000virtual:astro:page:src/pages/workspace/settings/project-template-validation@_@astro":"chunks/project-template-validation_C0LOTHto.mjs","\u0000virtual:astro:page:src/pages/workspace/api/project-template-validation@_@ts":"chunks/project-template-validation_D91UBXiG.mjs","\u0000virtual:astro:page:src/pages/workspace/settings/project-template-versions@_@astro":"chunks/project-template-versions_B7fuYD0y.mjs","\u0000virtual:astro:page:src/pages/workspace/api/project-template-versions@_@ts":"chunks/project-template-versions_uDo-E7Tq.mjs","\u0000virtual:astro:page:src/pages/workspace/api/project-templates@_@ts":"chunks/project-templates_BHfn4yXG.mjs","\u0000virtual:astro:page:src/pages/workspace/settings/project-templates@_@astro":"chunks/project-templates_Deume84K.mjs","\u0000virtual:astro:page:src/pages/workspace/queue-test@_@astro":"chunks/queue-test_Do_iBFxK.mjs","\u0000virtual:astro:page:src/pages/workspace/api/queue@_@ts":"chunks/queue_B_QVTrcL.mjs","\u0000virtual:astro:page:src/pages/workspace/rfqs/[id]/quotations@_@astro":"chunks/quotations_CJZh0jbu.mjs","\u0000virtual:astro:page:src/pages/workspace/rfqs/[id]/documents/quote-ready@_@ts":"chunks/quote-ready_DENXHr01.mjs","\u0000virtual:astro:page:src/pages/workspace/rfqs/[id]/documents/quote-revisions@_@ts":"chunks/quote-revisions_BE1xe6gE.mjs","\u0000virtual:astro:page:src/pages/workspace/rfqs/[id]/documents/quote-submitted@_@ts":"chunks/quote-submitted_DYyg6jwR.mjs","C:/Sheet Metal Calculator/src/lib/timeplan-import/reconciliation-service.ts":"chunks/reconciliation-service_I0ockZPE.mjs","C:/Sheet Metal Calculator/src/lib/timeplan-import/adapters/register-excel-adapter.ts":"chunks/register-excel-adapter_CzsdRJTv.mjs","C:/Sheet Metal Calculator/src/lib/timeplan-import/adapters/register-ms-project-mpp-adapter.ts":"chunks/register-ms-project-mpp-adapter_DG1FLXBp.mjs","C:/Sheet Metal Calculator/src/lib/timeplan-import/adapters/register-ms-project-xml-adapter.ts":"chunks/register-ms-project-xml-adapter_C_737zxE.mjs","\u0000virtual:astro:page:src/pages/workspace/api/reminders@_@ts":"chunks/reminders_oo9b4OYa.mjs","\u0000virtual:astro:page:src/pages/workspace/api/reports@_@ts":"chunks/reports_CiXtAS5b.mjs","\u0000virtual:astro:page:src/pages/workspace/resend-invite@_@ts":"chunks/resend-invite_NvcJxW8h.mjs","\u0000virtual:astro:page:src/pages/workspace/rfqs/[id]/documents/response-summary@_@ts":"chunks/response-summary_DypSsIEr.mjs","\u0000virtual:astro:page:src/pages/workspace/rfqs/reviews@_@astro":"chunks/reviews_InIbrKY1.mjs","\u0000virtual:astro:page:src/pages/workspace/api/rfq-communications@_@ts":"chunks/rfq-communications_CaLMyM4i.mjs","\u0000virtual:astro:page:src/pages/workspace/settings/rfq-project-mapping@_@astro":"chunks/rfq-project-mapping_DnV1xpYd.mjs","\u0000virtual:astro:page:src/pages/workspace/calculations/api/save@_@astro":"chunks/save_qJ2LL92k.mjs","\u0000virtual:astro:page:src/pages/workspace/api/scheduling@_@ts":"chunks/scheduling_Cng6J4jS.mjs","\u0000virtual:astro:page:src/pages/workspace/api/seed-demo-projects@_@ts":"chunks/seed-demo-projects_1c_HrDaG.mjs","\u0000virtual:astro:page:src/pages/workspace/api/seed-demo-users@_@ts":"chunks/seed-demo-users_D_yOEpbh.mjs","\u0000virtual:astro:page:src/pages/workspace/seed-demo@_@ts":"chunks/seed-demo_BfKbt4Wy.mjs","\u0000virtual:astro:page:src/pages/workspace/api/seed-uat-demo@_@ts":"chunks/seed-uat-demo_l8Z3qmVn.mjs","\u0000virtual:astro:page:src/pages/workspace/onboarding/skip@_@ts":"chunks/skip_fyu09_-z.mjs","\u0000virtual:astro:page:src/pages/workspace/rfqs/[id]/documents/sourcing-review@_@ts":"chunks/sourcing-review_D3lrtAgD.mjs","\u0000virtual:astro:page:src/pages/workspace/api/subscription@_@ts":"chunks/subscription_BQc45UrC.mjs","\u0000virtual:astro:page:src/pages/workspace/settings/team@_@astro":"chunks/team_D-JQVHwh.mjs","\u0000virtual:astro:page:src/pages/workspace/api/template-dependencies@_@ts":"chunks/template-dependencies_KPCGtcIm.mjs","\u0000virtual:astro:page:src/pages/workspace/settings/templates@_@astro":"chunks/templates_BzYWXG2q.mjs","\u0000virtual:astro:page:src/pages/workspace/api/timeline@_@ts":"chunks/timeline_BiLEjAbL.mjs","\u0000virtual:astro:page:src/pages/workspace/api/timeplan-import@_@ts":"chunks/timeplan-import_CPkfbkTG.mjs","\u0000virtual:astro:page:src/pages/workspace/rfqs/[id]/documents/tool-eng-review@_@ts":"chunks/tool-eng-review_5vPkrRVs.mjs","\u0000virtual:astro:page:src/pages/workspace/api/upload-test@_@ts":"chunks/upload-test_D4GQfQGW.mjs","\u0000virtual:astro:page:src/pages/workspace/settings/workflow-templates@_@astro":"chunks/workflow-templates_irzvRVAy.mjs","\u0000virtual:astro:page:src/pages/workspace/rfqs/[id]/workflow@_@ts":"chunks/workflow_BHfvDjo2.mjs","\u0000virtual:astro:page:src/pages/workspace/api/workflow@_@ts":"chunks/workflow_M4VpbEQ7.mjs","C:/Sheet Metal Calculator/src/pages/bend-allowance-calculator.astro?astro&type=script&index=0&lang.ts":"_astro/bend-allowance-calculator.astro_astro_type_script_index_0_lang.B__Rq6ZV.js","C:/Sheet Metal Calculator/src/pages/blanks-per-sheet-calculator.astro?astro&type=script&index=0&lang.ts":"_astro/blanks-per-sheet-calculator.astro_astro_type_script_index_0_lang.B2vSea8m.js","C:/Sheet Metal Calculator/src/pages/bom-cost-calculator-part3.astro?astro&type=script&index=0&lang.ts":"_astro/bom-cost-calculator-part3.astro_astro_type_script_index_0_lang.UCL9iow0.js","C:/Sheet Metal Calculator/src/pages/bom-cost-calculator.astro?astro&type=script&index=0&lang.ts":"_astro/bom-cost-calculator.astro_astro_type_script_index_0_lang.CRUIe1Q6.js","C:/Sheet Metal Calculator/src/pages/coil-id-calculator.astro?astro&type=script&index=0&lang.ts":"_astro/coil-id-calculator.astro_astro_type_script_index_0_lang.BYEDqWri.js","C:/Sheet Metal Calculator/src/pages/coil-length-calculator.astro?astro&type=script&index=0&lang.ts":"_astro/coil-length-calculator.astro_astro_type_script_index_0_lang.7W99h9KU.js","C:/Sheet Metal Calculator/src/pages/coil-od-calculator.astro?astro&type=script&index=0&lang.ts":"_astro/coil-od-calculator.astro_astro_type_script_index_0_lang.CF-cHHw-.js","C:/Sheet Metal Calculator/src/pages/coil-thickness-calculator.astro?astro&type=script&index=0&lang.ts":"_astro/coil-thickness-calculator.astro_astro_type_script_index_0_lang.FvRybrjd.js","C:/Sheet Metal Calculator/src/pages/coil-weight-calculator.astro?astro&type=script&index=0&lang.ts":"_astro/coil-weight-calculator.astro_astro_type_script_index_0_lang.CaDgNWgY.js","C:/Sheet Metal Calculator/src/pages/coil-width-calculator.astro?astro&type=script&index=0&lang.ts":"_astro/coil-width-calculator.astro_astro_type_script_index_0_lang.B0Yyzslk.js","C:/Sheet Metal Calculator/src/pages/contact-us.astro?astro&type=script&index=0&lang.ts":"_astro/contact-us.astro_astro_type_script_index_0_lang.DhQNyvLK.js","C:/Sheet Metal Calculator/src/pages/cycle-time-calculator.astro?astro&type=script&index=0&lang.ts":"_astro/cycle-time-calculator.astro_astro_type_script_index_0_lang.Ck9oD22z.js","C:/Sheet Metal Calculator/src/pages/die-clearance-calculator.astro?astro&type=script&index=0&lang.ts":"_astro/die-clearance-calculator.astro_astro_type_script_index_0_lang.vqppoaj6.js","C:/Sheet Metal Calculator/src/pages/flat-pattern-calculator.astro?astro&type=script&index=0&lang.ts":"_astro/flat-pattern-calculator.astro_astro_type_script_index_0_lang.BaHZwbF_.js","C:/Sheet Metal Calculator/src/pages/workspace/rfqs/index.astro?astro&type=script&index=0&lang.ts":"_astro/index.astro_astro_type_script_index_0_lang.BTJItCzu.js","C:/Sheet Metal Calculator/src/pages/workspace/rfqs/[id]/index.astro?astro&type=script&index=0&lang.ts":"_astro/index.astro_astro_type_script_index_0_lang.Bw0ulHDM.js","C:/Sheet Metal Calculator/src/pages/workspace/tasks/index.astro?astro&type=script&index=0&lang.ts":"_astro/index.astro_astro_type_script_index_0_lang.CmkE_kTb.js","C:/Sheet Metal Calculator/src/pages/workspace/index.astro?astro&type=script&index=0&lang.ts":"_astro/index.astro_astro_type_script_index_0_lang.DKacxD2y.js","C:/Sheet Metal Calculator/src/pages/workspace/my-work/index.astro?astro&type=script&index=0&lang.ts":"_astro/index.astro_astro_type_script_index_0_lang.De7pSXuw.js","C:/Sheet Metal Calculator/src/pages/workspace/queue/index.astro?astro&type=script&index=0&lang.ts":"_astro/index.astro_astro_type_script_index_0_lang.DuTRFQ2p.js","C:/Sheet Metal Calculator/src/pages/workspace/my-work/index.astro?astro&type=script&index=1&lang.ts":"_astro/index.astro_astro_type_script_index_1_lang.ByilfiU8.js","C:/Sheet Metal Calculator/src/pages/workspace/my-work/index.astro?astro&type=script&index=2&lang.ts":"_astro/index.astro_astro_type_script_index_2_lang.BupXW4jp.js","C:/Sheet Metal Calculator/src/pages/workspace/my-work/index.astro?astro&type=script&index=3&lang.ts":"_astro/index.astro_astro_type_script_index_3_lang.BTMWGSEY.js","C:/Sheet Metal Calculator/src/pages/workspace/my-work/index.astro?astro&type=script&index=4&lang.ts":"_astro/index.astro_astro_type_script_index_4_lang.BPMr5xqM.js","C:/Sheet Metal Calculator/src/pages/workspace/my-work/index.astro?astro&type=script&index=5&lang.ts":"_astro/index.astro_astro_type_script_index_5_lang.CpnALsNm.js","C:/Sheet Metal Calculator/src/pages/material-cost-calculator.astro?astro&type=script&index=0&lang.ts":"_astro/material-cost-calculator.astro_astro_type_script_index_0_lang.DVKg0XsF.js","C:/Sheet Metal Calculator/src/pages/workspace/projects/new.astro?astro&type=script&index=0&lang.ts":"_astro/new.astro_astro_type_script_index_0_lang.BWehf-I9.js","C:/Sheet Metal Calculator/src/pages/workspace/rfqs/new.astro?astro&type=script&index=0&lang.ts":"_astro/new.astro_astro_type_script_index_0_lang.CIw5qmMv.js","C:/Sheet Metal Calculator/src/pages/press-tonnage-calculator.astro?astro&type=script&index=0&lang.ts":"_astro/press-tonnage-calculator.astro_astro_type_script_index_0_lang.DFOunEuM.js","C:/Sheet Metal Calculator/src/pages/workspace/settings/project-template-milestones.astro?astro&type=script&index=0&lang.ts":"_astro/project-template-milestones.astro_astro_type_script_index_0_lang.DLSbHXut.js","C:/Sheet Metal Calculator/src/pages/workspace/settings/project-templates.astro?astro&type=script&index=0&lang.ts":"_astro/project-templates.astro_astro_type_script_index_0_lang.ByKZint-.js","C:/Sheet Metal Calculator/src/pages/sheet-metal-calculator.astro?astro&type=script&index=0&lang.ts":"_astro/sheet-metal-calculator.astro_astro_type_script_index_0_lang.CxfpePEa.js","C:/Sheet Metal Calculator/src/pages/springback-calculator.astro?astro&type=script&index=0&lang.ts":"_astro/springback-calculator.astro_astro_type_script_index_0_lang.CwYkLCww.js","C:/Sheet Metal Calculator/src/pages/steel-weight-calculator.astro?astro&type=script&index=0&lang.ts":"_astro/steel-weight-calculator.astro_astro_type_script_index_0_lang.D2AUBxbV.js","astro:scripts/before-hydration.js":""},"inlinedScripts":[["C:/Sheet Metal Calculator/src/pages/contact-us.astro?astro&type=script&index=0&lang.ts","globalThis.process??={},globalThis.process.env??={},document.getElementById(`contactForm`).addEventListener(`submit`,e=>{e.preventDefault(),e.target.classList.add(`hidden`),document.getElementById(`successMsg`).classList.remove(`hidden`)});"],["C:/Sheet Metal Calculator/src/pages/workspace/rfqs/index.astro?astro&type=script&index=0&lang.ts","globalThis.process??={},globalThis.process.env??={},document.querySelectorAll(`select[data-key]`).forEach(e=>{e.addEventListener(`change`,e=>{let t=e.target,n=t.dataset.key,r=new URL(window.location.href);t.value?r.searchParams.set(n,t.value):r.searchParams.delete(n),r.searchParams.delete(`page`),window.location.href=r.toString()})}),document.getElementById(`per-page-select`)?.addEventListener(`change`,e=>{let t=e.target,n=new URL(window.location.href);n.searchParams.set(`per_page`,t.value),n.searchParams.delete(`page`),window.location.href=n.toString()}),document.getElementById(`apply-date-range`)?.addEventListener(`click`,()=>{let e=document.getElementById(`from-date`).value,t=document.getElementById(`to-date`).value,n=new URL(window.location.href);e?n.searchParams.set(`from_date`,e):n.searchParams.delete(`from_date`),t?n.searchParams.set(`to_date`,t):n.searchParams.delete(`to_date`),n.searchParams.delete(`page`),window.location.href=n.toString()}),document.getElementById(`clear-date-range`)?.addEventListener(`click`,()=>{let e=new URL(window.location.href);e.searchParams.delete(`from_date`),e.searchParams.delete(`to_date`),e.searchParams.delete(`page`),window.location.href=e.toString()});"],["C:/Sheet Metal Calculator/src/pages/workspace/rfqs/[id]/index.astro?astro&type=script&index=0&lang.ts","globalThis.process??={},globalThis.process.env??={},(()=>{let e=document.getElementById(`idriver-form`);document.getElementById(`idriver-view`);let t=document.getElementById(`idriver-edit-btn`),n=document.getElementById(`idriver-assign-btn`),r=document.getElementById(`idriver-cancel-btn`),i=document.getElementById(`idriver-role`),a=document.getElementById(`idriver-person`);function o(){e?.classList.remove(`hidden`),window.__idriverRefilter?.(!0)}function s(){e?.classList.add(`hidden`)}if(t?.addEventListener(`click`,o),n?.addEventListener(`click`,o),r?.addEventListener(`click`,s),i&&a){let e=Array.from(a.options).filter(e=>e.value).map(e=>({value:e.value,text:e.text,roleId:e.getAttribute(`data-role-id`)||``,selected:e.selected}));function t(t=!1){let n=i.value,r=t?a.value:``;a.innerHTML=`<option value=\"\">Select person</option>`;let o=n?e.filter(e=>e.roleId===n):[];for(let e of o){let t=document.createElement(`option`);t.value=e.value,t.textContent=e.text,t.setAttribute(`data-role-id`,e.roleId),e.value===r&&(t.selected=!0),a.appendChild(t)}a.disabled=!n}i.addEventListener(`change`,()=>t(!1)),t(!0),window.__idriverRefilter=t}})(),(function(){let e=document.getElementById(`rfq-back-link`);if(!e)return;let t=e.getAttribute(`data-rfq-id`)||``,n=`rfqBack:`+t;function r(e){let t=e.match(/^\\/workspace\\/rfqs\\/([^\\/]+)\\/?$/);return!!t&&![`new`,`pipeline`,`costing-audit`,`reviews`].includes(t[1])}function i(e){return e===`/workspace`||e===`/workspace/`?`Dashboard`:e.startsWith(`/workspace/queue`)?`My Queue`:e.startsWith(`/workspace/tasks`)?`Completed Work`:e.startsWith(`/workspace/search`)?`Search Results`:e.startsWith(`/workspace/rfqs/pipeline`)?`Pipeline`:e.startsWith(`/workspace/rfqs/reviews`)?`Parallel Reviews`:e.startsWith(`/workspace/rfqs`)?`RFQs`:e.startsWith(`/workspace/customers/`)?`Customer`:e.startsWith(`/workspace/customers`)?`Customers`:e.startsWith(`/workspace/projects/`)?`Project`:e.startsWith(`/workspace/projects`)?`Projects`:e.startsWith(`/workspace/analytics`)?`Analytics`:e.startsWith(`/workspace/reports`)?`Reports`:`Back`}let a=``;try{if(document.referrer){let e=new URL(document.referrer);e.origin===location.origin&&!(e.pathname===`/workspace/rfqs/`+t||e.pathname===`/workspace/rfqs/`+t+`/`)&&!r(e.pathname)&&(a=e.pathname+e.search)}}catch{}let o=``;try{a?(o=a,sessionStorage.setItem(n,o)):o=sessionStorage.getItem(n)||``}catch{o=a}if(o){let t=o.split(`?`)[0];e.setAttribute(`href`,o),e.textContent=`← `+i(t),e.addEventListener(`click`,function(e){a&&a===o&&history.length>1&&(e.preventDefault(),history.back())})}})();"],["C:/Sheet Metal Calculator/src/pages/workspace/tasks/index.astro?astro&type=script&index=0&lang.ts","globalThis.process??={},globalThis.process.env??={},document.querySelectorAll(`[data-modal]`).forEach(e=>{e.addEventListener(`click`,()=>{let t=e.getAttribute(`data-modal`);t&&document.getElementById(t)?.showModal()})});"],["C:/Sheet Metal Calculator/src/pages/workspace/index.astro?astro&type=script&index=0&lang.ts","globalThis.process??={},globalThis.process.env??={};var e=5;document.querySelectorAll(`[data-paginated-col]`).forEach(t=>{let n=t.querySelector(`[data-paginated-list]`);if(!n)return;let r=Array.from(n.querySelectorAll(`[data-paginated-item]`));if(r.length<=e)return;let i=0,a=Math.ceil(r.length/e),o=document.createElement(`div`);o.className=`flex items-center justify-between mt-2`,o.innerHTML=`<button data-prev class=\"text-[10px] px-2 py-0.5 rounded bg-surface-elevated border border-border hover:bg-surface-card disabled:opacity-40 disabled:cursor-not-allowed\">&larr; Prev</button><span data-info class=\"text-[10px] text-text-muted\"></span><button data-next class=\"text-[10px] px-2 py-0.5 rounded bg-surface-elevated border border-border hover:bg-surface-card disabled:opacity-40 disabled:cursor-not-allowed\">Next &rarr;</button>`,n.after(o);let s=o.querySelector(`[data-prev]`),c=o.querySelector(`[data-next]`),l=o.querySelector(`[data-info]`);function u(){r.forEach((t,n)=>{t.style.display=n>=i*e&&n<(i+1)*e?``:`none`}),l.textContent=`${i+1} / ${a}`,s.disabled=i===0,c.disabled=i===a-1}s.addEventListener(`click`,()=>{i--,u()}),c.addEventListener(`click`,()=>{i++,u()}),u()});"],["C:/Sheet Metal Calculator/src/pages/workspace/my-work/index.astro?astro&type=script&index=2&lang.ts","globalThis.process??={},globalThis.process.env??={},(function(){let e=e=>document.getElementById(e);function t(e){if(e==null)return``;let t=document.createElement(`div`);return t.textContent=String(e),t.innerHTML}function n(e,n){if(e==null||e===``)return null;let r=Number(e);if(!isFinite(r))return null;try{return new Intl.NumberFormat(`en-IN`,{style:`currency`,currency:n||`INR`,maximumFractionDigits:0}).format(r)}catch{return`${t(n||``)} ${r.toLocaleString(`en-IN`)}`.trim()}}function r(e){if(!e)return null;let t=new Date(String(e).slice(0,10)+`T00:00:00`);return isNaN(t.getTime())?null:t.toLocaleDateString(`en-IN`,{day:`2-digit`,month:`short`,year:`numeric`})}function i(e){return`/workspace/projects/${e}/?action=start_execution`}function a(e,n){return n==null||n===``?``:`\n      <div class=\"flex items-baseline gap-2\">\n        <span class=\"text-[10px] uppercase tracking-wider text-text-muted w-20 shrink-0\">${t(e)}</span>\n        <span class=\"text-xs text-text truncate\">${t(n)}</span>\n      </div>`}function o(e){let o=n(e.rfq_value,e.rfq_currency),s=[e.lead_user_name,e.lead_role_name].filter(Boolean).join(` · `),c=r(e.proposed_start_date);return`\n      <div class=\"bg-surface-card border border-border rounded-xl p-4 flex flex-col gap-3\">\n        <div>\n          <div class=\"text-[10px] font-semibold uppercase tracking-wider text-primary mb-1\">RFQ Won — Awaiting Execution</div>\n          <div class=\"text-sm font-semibold text-text truncate\">${t(e.project_name||e.project_number)}</div>\n          <div class=\"text-xs text-text-muted truncate\">${t(e.project_number)}${e.customer_name?` · `+t(e.customer_name):``}</div>\n        </div>\n        <div class=\"space-y-1\">\n          ${a(`Customer`,e.customer_name)}\n          ${a(`Won RFQ`,e.rfq_number)}\n          ${o?a(`Value`,o):``}\n          ${a(`Project Lead`,s||null)}\n          ${a(`Template`,e.template_name)}\n          ${a(`Calendar`,e.calendar_name)}\n          ${c?a(`Start`,c):``}\n        </div>\n        <a href=\"${t(i(e.project_id))}\"\n           class=\"mt-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-primary text-white text-xs font-semibold hover:bg-primary/90 transition-colors\">\n          <svg class=\"w-3.5 h-3.5\" fill=\"none\" viewBox=\"0 0 24 24\" stroke=\"currentColor\" stroke-width=\"2\"><path stroke-linecap=\"round\" stroke-linejoin=\"round\" d=\"M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z\"/><path stroke-linecap=\"round\" stroke-linejoin=\"round\" d=\"M21 12a9 9 0 11-18 0 9 9 0 0118 0z\"/></svg>\n          Start Project Execution\n        </a>\n      </div>`}function s(t){let n=e(`mw-pending-exec-section`),r=e(`mw-pending-exec-list`),i=e(`mw-pending-exec-count`);if(!n||!r)return;let a=t&&Array.isArray(t.handoffs)?t.handoffs:[];if(a.length===0){n.classList.add(`hidden`),r.innerHTML=``;return}r.innerHTML=a.map(o).join(``),i&&(i.textContent=a.length===1?`1 project awaiting your action`:`${a.length} projects awaiting your action`),n.classList.remove(`hidden`)}async function c(){try{let e=await fetch(`/workspace/api/my-work-pending-execution`);if(!e.ok)return;let t=await e.json();t&&t.success&&s(t.data)}catch(e){console.error(`[My Work Pending Execution] load error:`,e)}}c()})();"],["C:/Sheet Metal Calculator/src/pages/workspace/projects/new.astro?astro&type=script&index=0&lang.ts","globalThis.process??={},globalThis.process.env??={};var e=document.getElementById(`step-1`),t=document.getElementById(`step-2`),n=document.getElementById(`next-step-btn`),r=document.getElementById(`prev-step-btn`),i=document.getElementById(`step-2-badge`),a=document.getElementById(`step-2-label`),o=document.getElementById(`customer_id`),s=document.getElementById(`project_name`),c=document.getElementById(`calendar_id`),l=document.getElementById(`team-validation-msg`);n.addEventListener(`click`,()=>{if(!o.value){o.focus(),o.reportValidity();return}if(!s.value.trim()){s.focus(),s.reportValidity();return}if(!c.value){c.focus(),c.reportValidity();return}e.classList.add(`hidden`),t.classList.remove(`hidden`),i.classList.remove(`bg-surface-elevated`,`border-border`,`text-text-muted`),i.classList.add(`bg-primary`,`text-white`),a.classList.remove(`text-text-muted`),a.classList.add(`text-text`)}),r.addEventListener(`click`,()=>{t.classList.add(`hidden`),e.classList.remove(`hidden`),i.classList.add(`bg-surface-elevated`,`border-border`,`text-text-muted`),i.classList.remove(`bg-primary`,`text-white`),a.classList.add(`text-text-muted`),a.classList.remove(`text-text`)});var u=document.querySelectorAll(`.team-primary`);function d(){let e=u.length,t=Array.from(u).filter(e=>e.value!==``).length;t>0&&t<e?(l.textContent=`Please assign a Primary Owner for every department before completing project setup. (${t} of ${e} assigned)`,l.classList.remove(`hidden`)):l.classList.add(`hidden`)}u.forEach(e=>e.addEventListener(`change`,d)),(()=>{let e=document.getElementById(`project_lead_role_id`),t=document.getElementById(`project_lead_user_id`),n=document.getElementById(`project-lead-person-hint`),r=document.getElementById(`project-lead-people`);if(!e||!t)return;let i=[];try{i=(r?JSON.parse(r.textContent||`[]`):[]).map(e=>({value:String(e.user_id??``),text:String(e.user_name??``),roleId:String(e.role_id??``)})).filter(e=>e.value)}catch{i=Array.from(t.options).filter(e=>e.value).map(e=>({value:e.value,text:e.text,roleId:e.getAttribute(`data-role-id`)||``}))}function a(){let r=e.value,a=t.value;if(t.innerHTML=`<option value=\"\">Not Assigned</option>`,!r){t.disabled=!0,n&&(n.textContent=`Filtered by the selected role. Select a role first.`);return}let o=i.filter(e=>e.roleId===r);if(o.length===0){t.value=``,t.disabled=!0,n&&(n.textContent=`No users available for this role.`);return}t.disabled=!1,n&&(n.textContent=`Filtered by the selected role.`);let s=new Set;for(let e of o){if(s.has(e.value))continue;s.add(e.value);let n=document.createElement(`option`);n.value=e.value,n.textContent=e.text,n.setAttribute(`data-role-id`,e.roleId),e.value===a&&(n.selected=!0),t.appendChild(n)}}e.addEventListener(`change`,a),a()})();"],["C:/Sheet Metal Calculator/src/pages/workspace/settings/project-templates.astro?astro&type=script&index=0&lang.ts","globalThis.process??={},globalThis.process.env??={};var e=document.getElementById(`create-template-name`),t=document.getElementById(`create-template-code`);e&&t&&e.addEventListener(`input`,()=>{t.value=e.value.toUpperCase().replace(/[^A-Z0-9]+/g,`-`).replace(/^-+|-+$/g,``).replace(/-{2,}/g,`-`).slice(0,50)});"]],"assets":["/active-step-ui.js","/apple-touch-icon.png","/commercial-quotation-ui.js","/customer-pricing-ui.js","/dept-review-ui.js","/favicon-96x96.png","/favicon.svg","/handoff-ui.js","/management-review-ui.js","/material-review-ui.js","/mfg-review-ui.js","/MfgCal-logo-favicon.svg","/MfgCal-logo1.svg","/MfgCal-logo2.svg","/parallel-review-readiness.js","/pd-consolidation-ui.js","/quote-preparation-ui.js","/quote-ready-ui.js","/quote-submitted-ui.js","/rfq-archive-readonly.js","/robots.txt","/site.webmanifest","/sitemap.xml","/sourcing-review-ui.js","/tool-eng-review-ui.js","/web-app-manifest-192x192.png","/web-app-manifest-512x512.png","/_headers","/_redirects","/fonts/inter-latin-wght-normal.woff2","/js/activity-workspace-1.js","/js/activity-workspace-2.js","/js/activity-workspace-3.js","/js/activity-workspace-4.js","/js/milestone-readiness-ui.js","/js/project-chat.js","/js/rfq-communication-composer.js","/js/timeplan-import-ui.js","/js/timeplan-reconciliation-ui.js","/_astro/bend-allowance-calculator.astro_astro_type_script_index_0_lang.B__Rq6ZV.js","/_astro/blanks-per-sheet-calculator.astro_astro_type_script_index_0_lang.B2vSea8m.js","/_astro/bom-cost-calculator-part3.astro_astro_type_script_index_0_lang.UCL9iow0.js","/_astro/bom-cost-calculator.astro_astro_type_script_index_0_lang.CRUIe1Q6.js","/_astro/bom-cost.CrGhC3OU.js","/_astro/coil-id-calculator.astro_astro_type_script_index_0_lang.BYEDqWri.js","/_astro/coil-length-calculator.astro_astro_type_script_index_0_lang.7W99h9KU.js","/_astro/coil-od-calculator.astro_astro_type_script_index_0_lang.CF-cHHw-.js","/_astro/coil-thickness-calculator.astro_astro_type_script_index_0_lang.FvRybrjd.js","/_astro/coil-validation.BpKD4hVR.js","/_astro/coil-weight-calculator.astro_astro_type_script_index_0_lang.CaDgNWgY.js","/_astro/coil-width-calculator.astro_astro_type_script_index_0_lang.B0Yyzslk.js","/_astro/cycle-time-calculator.astro_astro_type_script_index_0_lang.Ck9oD22z.js","/_astro/die-clearance-calculator.astro_astro_type_script_index_0_lang.vqppoaj6.js","/_astro/flat-pattern-calculator.astro_astro_type_script_index_0_lang.BaHZwbF_.js","/_astro/index.astro_astro_type_script_index_0_lang.De7pSXuw.js","/_astro/index.astro_astro_type_script_index_0_lang.DuTRFQ2p.js","/_astro/index.astro_astro_type_script_index_1_lang.ByilfiU8.js","/_astro/index.astro_astro_type_script_index_3_lang.BTMWGSEY.js","/_astro/index.astro_astro_type_script_index_4_lang.BPMr5xqM.js","/_astro/index.astro_astro_type_script_index_5_lang.CpnALsNm.js","/_astro/material-cost-calculator.astro_astro_type_script_index_0_lang.DVKg0XsF.js","/_astro/material-dropdown.DnPWImCA.js","/_astro/materials.C6vv50jK.js","/_astro/new.astro_astro_type_script_index_0_lang.CIw5qmMv.js","/_astro/press-tonnage-calculator.astro_astro_type_script_index_0_lang.DFOunEuM.js","/_astro/project-template-milestones.astro_astro_type_script_index_0_lang.DLSbHXut.js","/_astro/result-actions._O7QkYLk.js","/_astro/sheet-metal-calculator.astro_astro_type_script_index_0_lang.CxfpePEa.js","/_astro/springback-calculator.astro_astro_type_script_index_0_lang.CwYkLCww.js","/_astro/steel-weight-calculator.astro_astro_type_script_index_0_lang.D2AUBxbV.js","/screenshots/activity.svg","/screenshots/customers.svg","/screenshots/dashboard.svg","/screenshots/due-dates.svg","/screenshots/rfq-detail.svg","/screenshots/rfq-list.svg","/_astro/Layout.EB13r6SA.css","/_astro/global.EB13r6SA.css","/403/index.html","/404.html","/500.html","/about-us/index.html","/bend-allowance-calculator/index.html","/blanks-per-sheet-calculator/index.html","/bom-cost-calculator/index.html","/coil-calculator/index.html","/coil-id-calculator/index.html","/coil-length-calculator/index.html","/coil-od-calculator/index.html","/coil-thickness-calculator/index.html","/coil-weight-calculator/index.html","/coil-width-calculator/index.html","/contact-us/index.html","/cycle-time-calculator/index.html","/die-clearance-calculator/index.html","/flat-pattern-calculator/index.html","/maintenance/index.html","/material-cost-calculator/index.html","/press-tonnage-calculator/index.html","/privacy-policy/index.html","/rfq-tracker/index.html","/sheet-metal-calculator/index.html","/springback-calculator/index.html","/steel-weight-calculator/index.html","/terms-and-conditions/index.html","/index.html"],"buildFormat":"directory","checkOrigin":true,"actionBodySizeLimit":1048576,"serverIslandBodySizeLimit":1048576,"allowedDomains":[],"key":"65lMl87pdkSwwUYTBsMxZmUGaZzdXekwNhc180k3108=","sessionConfig":{"driver":"unstorage/drivers/cloudflare-kv-binding","options":{"binding":"SESSION"}},"image":{},"devToolbar":{"enabled":false,"debugInfoOutput":""},"logLevel":"info","shouldInjectCspMetaTags":false});
var manifestRoutes = _manifest.routes;
var manifest = Object.assign(_manifest, {
	renderers,
	actions: () => import("./chunks/noop-entrypoint_BYLrzUxc.mjs"),
	middleware: () => import("./virtual_astro_middleware.mjs"),
	sessionDriver: () => import("./chunks/_virtual_astro_session-driver_TyipGO2P.mjs"),
	serverIslandMappings: () => import("./chunks/_virtual_astro_server-island-manifest_q0HM18kM.mjs"),
	routes: manifestRoutes,
	pageMap
});
//#endregion
//#region node_modules/astro/dist/core/app/entrypoints/virtual/prod.js
var createApp$1 = ({ streaming } = {}) => {
	const app = new App(manifest, streaming);
	app.setFetchHandler(_virtual_astro_fetchable_default);
	return app;
};
//#endregion
//#region node_modules/astro/dist/core/app/entrypoints/virtual/index.js
var createApp = createApp$1;
//#endregion
//#region node_modules/@astrojs/cloudflare/node_modules/@astrojs/internal-helpers/dist/request.js
function getFirstForwardedValue(multiValueHeader) {
	return multiValueHeader?.toString()?.split(",").map((e) => e.trim())?.[0];
}
var IP_RE = /^[0-9a-fA-F.:]{1,45}$/;
function isValidIpAddress(value) {
	return IP_RE.test(value);
}
function getValidatedIpFromHeader(headerValue) {
	const raw = getFirstForwardedValue(headerValue);
	if (raw && isValidIpAddress(raw)) return raw;
}
//#endregion
//#region node_modules/@astrojs/cloudflare/dist/utils/cf-helpers.js
function matchStaticAsset(manifest, requestUrl, env) {
	const { pathname } = new URL(requestUrl);
	if (manifest.assets.has(pathname)) return env.ASSETS.fetch(requestUrl.replace(/\.html$/, ""));
}
async function fallbackToAssets(requestUrl, env) {
	const asset = await env.ASSETS.fetch(requestUrl.replace(/index.html$/, "").replace(/\.html$/, ""));
	if (asset.status !== 404) return asset;
}
function createErrorPageFetch(env) {
	return async (url) => {
		return env.ASSETS.fetch(url.replace(/\.html$/, ""));
	};
}
function createLocals(ctx) {
	const locals = { cfContext: ctx };
	Object.defineProperty(locals, "runtime", {
		enumerable: false,
		value: {
			get env() {
				throw new Error(`Astro.locals.runtime.env has been removed in Astro v6. Use 'import { env } from "cloudflare:workers"' instead.`);
			},
			get cf() {
				throw new Error(`Astro.locals.runtime.cf has been removed in Astro v6. Use 'Astro.request.cf' instead.`);
			},
			get caches() {
				throw new Error(`Astro.locals.runtime.caches has been removed in Astro v6. Use the global 'caches' object instead.`);
			},
			get ctx() {
				throw new Error(`Astro.locals.runtime.ctx has been removed in Astro v6. Use 'Astro.locals.cfContext' instead.`);
			}
		}
	});
	return locals;
}
function getClientAddress(request) {
	return getValidatedIpFromHeader(request.headers.get("cf-connecting-ip"));
}
//#endregion
//#region node_modules/@astrojs/cloudflare/dist/utils/cf.js
function injectSessionBinding(manifest, env) {
	if (env["SESSION"]) {
		const sessionConfigOptions = manifest.sessionConfig?.options ?? {};
		Object.assign(sessionConfigOptions, { binding: env[sessionKVBindingName] });
	}
}
var app = createApp();
async function handle(request, env, context) {
	injectSessionBinding(app.manifest, env);
	const staticAsset = matchStaticAsset(app.manifest, request.url, env);
	if (staticAsset) return staticAsset;
	let routeData = void 0;
	if (app.isDev()) {
		const result = await app.devMatch(app.getPathnameFromRequest(request));
		if (result) routeData = result.routeData;
	} else routeData = app.match(request);
	if (!routeData) {
		const asset = await fallbackToAssets(request.url, env);
		if (asset) return asset;
	}
	const locals = createLocals(context);
	const waitUntil = context.waitUntil.bind(context);
	const response = await app.render(request, {
		routeData,
		locals,
		waitUntil,
		prerenderedErrorPageFetch: createErrorPageFetch(env),
		clientAddress: getClientAddress(request)
	});
	if (app.setCookieHeaders) for (const setCookieHeader of app.setCookieHeaders(response)) response.headers.append("Set-Cookie", setCookieHeader);
	return response;
}
//#endregion
//#region \0virtual:cloudflare/worker-entry
var worker_entry_default = { fetch: handle };
//#endregion
export { worker_entry_default as default };

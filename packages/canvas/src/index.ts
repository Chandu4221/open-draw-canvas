/// @open-draw/canvas — public SDK contract surface.
/// Pure interaction core and batteries-included visual canvas controller.

export const CANVAS_VERSION = "0.11.0" as const;

export {
  type Camera,
  DEFAULT_CAMERA,
  MAX_ZOOM,
  MIN_ZOOM,
  cameraToViewportBox,
  panBy,
  screenToWorld,
  worldToScreen,
  zoomAt,
} from "./camera";

export {
  type CanvasEvent,
  CANVAS_EVENTS,
  CONTROLLER_EVENTS,
  type ControllerEvent,
  type DoubleClickEvent,
  type KeyEscapeEvent,
  type PointerCancelEvent,
  type PointerDownEvent,
  type PointerMoveEvent,
  type PointerUpEvent,
  type CanvasWheelEvent,
  type WheelEvent, // deprecated alias
} from "./events";

export {
  type PinchDelta,
  type TouchTracker,
  addTouchPointer,
  createTouchTracker,
  removeTouchPointer,
  updateTouchPointer,
} from "./touch-gesture";

export {
  type SnapAxis,
  SNAP_AXES,
  type SnapEdge,
  SNAP_EDGES,
  DEFAULT_SNAP_THRESHOLD_PX,
  type SnapTarget,
  type SnapGuide,
  type SnapResult,
  type SnapOptions,
  type SnapPriority,
  type SnapEdgeConstraints,
  ALL_SNAP_EDGES,
  HANDLE_SNAP_EDGES,
  computeSnap,
  computeHandleSnap,
  resolvePointerSnap,
  type PointerSnapContext,
  snapGuidesToSvg,
  renderGridToSvg,
} from "./snap-solver";

export type {
  GridSnapConfig,
  ResolvedToolbarItem,
  SnapConfig,
  ToolbarConfig,
  ToolbarPosition,
} from "./editor-types";
export type { DistributeAxis, ShapeAlignment } from "./editor-layout";

export { CanvasError, CANVAS_ERRORS, type CanvasErrorCode } from "./errors";

export {
  MIN_SHAPE_SIZE,
  constrainLineAngle45,
  constrainPointSquare,
  constrainResizePoint,
  flipHandle,
  normalizeBox,
  resizeBox,
  resizeBoxWithHandle,
  unionBoxes,
} from "./geometry";

export { type GestureKind, GESTURE_KINDS } from "./gestures";

export { type HandleId, HANDLES } from "./handles";

export {
  boxIntersectsBox,
  HANDLE_PICK_RADIUS_PX,
  pickHandle,
  pickShape,
  pickShapesInBox,
  pointInBox,
  resolveSelectionDrillDown,
} from "./hit-test";

export {
  type SpatialIndex,
  type SpatialIndexItem,
  type SpatialNode,
  type SpatialLeafNode,
  type SpatialInternalNode,
  type SpatialBoundingBox,
  SPATIAL_NODE_CAPACITY,
  createSpatialIndex,
  querySpatialIndexPoint,
  querySpatialIndexBox,
  buildSpatialIndexFromDocument,
} from "./spatial/spatial-index";

export {
  DEFAULT_MAX_INCREMENTAL_BATCH,
  updateSpatialIndexItem,
  findIncrementalSpatialChanges,
  updateSpatialIndexFromDocument,
} from "./spatial/spatial-incremental";

export {
  computeBoxIoa,
  deriveZIndexMetrics,
  deriveRelativeParentGeometry,
  deriveSpatialRelationships,
  deriveDocumentSpatialMap,
  type DocumentSpatialEntry,
} from "./spatial/spatial-relationships";

export { INITIAL_MACHINE_STATE, type MachineState, transition } from "./machine";

export {
  createShapeKindRegistry,
  registerShapeKind,
  type ShapeHitTester,
  type ShapeKindRegistration,
  type ShapeKindRegistry,
  validateRegistration,
} from "./register-shape-kind";

export {
  clearSelection,
  EMPTY_SELECTION,
  isSelected,
  type Selection,
  selectMany,
  selectOne,
  selectedIds,
  singleSelected,
  toggleSelection,
} from "./selection";

export { type CanvasStateId, STATES } from "./states";

export {
  TOOLS,
  isValidCustomToolId,
  parseCustomToolId,
  type BuiltinToolId,
  type CustomToolId,
  type ToolId,
} from "./tools";

export type {
  CanvasPlugin,
  CustomToolDefinition,
  PluginShortcut,
  PluginToolPointerContext,
  ToolbarItemDescriptor,
} from "./plugin";

export { type CanvasController, type CanvasOptions, createCanvas } from "./create-canvas";

export {
  createEditor,
  type Editor,
  type EditorOptions,
  type EditorOverlayContext,
  type SetDocumentOptions,
} from "./editor";

export { exportDocumentToSvg, type SvgExportOptions } from "./editor-export";

export {
  createShapeIdGenerator,
  type ShapeIdGenerator,
  type ShapeIdSequence,
  type NestingMode,
  DEFAULT_TEXT_SHAPE_DIMENSIONS,
} from "./editor-gestures";

export { DEFAULT_SHAPE_REGISTRATIONS } from "./default-shapes";

export {
  type CustomShapeCreateOptions,
  type CustomShapeExtension,
  createDefaultCustomShape,
  validateCustomShapeExtension,
} from "./extension";

export {
  type BoundingBox,
  type CapabilityId,
  CAPABILITIES,
  type CustomShapeContract,
  type CustomShapeKind,
  isValidCustomShapeKind,
  parseCustomShapeKind,
  type Point,
  type ShapeId,
  parseShapeId,
  ROOT_ID,
  isRootId,
  type ShapeKind,
  type BuiltinShapeKind,
  SHAPE_KINDS,
  SHAPE_KIND_LABELS,
  type FillStyle,
  FILL_STYLES,
  FILL_STYLE_VALUES,
  type PluginId,
  isValidPluginId,
  parsePluginId,
  type SpatialAlignments,
  type SpatialRelationships,
  type ZIndexMetrics,
  type RelativeParentGeometry,
  type SpatialScope,
  SPATIAL_SCOPES,
  type SpatialExtractionOptions,
} from "@open-draw/contracts";

// Re-exported document operations
export {
  createDocument,
  type Document,
  type Shape,
  type GroupShape,
  type RectShape,
  type EllipseShape,
  type LineShape,
  type PenPathShape,
  type TextShape,
  type SerializedDocument,
  serializeDocument,
  parseDocument,
  createTransaction,
  applyTransaction,
  type Transaction,
  type TransactionResult,
  type Command,
  COMMANDS,
  type CommandId,
  type SetShapeStyle,
  applySetShapeStyle,
  type SetShapePluginData,
  applySetShapePluginData,
  shapeListInOrder,
  ancestorsOf,
  childrenOf,
  subtreeOf,
  absoluteBoundingBox,
  createGroup,
  createRect,
  createEllipse,
  createLine,
  createPenPath,
  createText,
  createCustomShape,
  CONTAINER_KINDS,
  type ShapeMeta,
  type BaseShape,
  BASE_SHAPE_KEYS,
  BASE_SHAPE_KEY_SET,
} from "@open-draw/document";

// Re-exported built-in shapes
export {
  GROUP_KIND,
  GROUP_CAPABILITIES,
  hitTestGroup,
  RECT_KIND,
  RECT_CAPABILITIES,
  hitTestRect,
  ELLIPSE_KIND,
  ELLIPSE_CAPABILITIES,
  hitTestEllipse,
  LINE_KIND,
  LINE_CAPABILITIES,
  hitTestLine,
  PEN_PATH_KIND,
  PEN_PATH_CAPABILITIES,
  hitTestPenPath,
  TEXT_KIND,
  TEXT_CAPABILITIES,
  hitTestText,
  BUILTIN_SHAPE_CAPABILITIES,
} from "@open-draw/shapes";

// Re-exported SVG renderer
export {
  documentToSvg,
  shapeToSvg,
  fallbackShapeToSvg,
  escapeXml,
  resolveShapeFill,
  type ResolvedFill,
  RENDER_STYLES,
  type RenderOptions,
  type ShapeSvgRenderer,
  type RendererFallbackEvent,
  selectionOverlayToSvg,
  previewBoxToSvg,
  previewLineToSvg,
  previewPenPathToSvg,
} from "@open-draw/renderer-svg";

// Re-exported input bindings
export {
  resolveKeyBinding,
  ACTIONS,
  type ActionId,
  DEFAULT_KEY_BINDINGS,
  type KeyBinding,
  type KeyboardEventDescriptor,
  shouldHandleKeyEvent,
} from "@open-draw/input";

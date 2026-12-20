import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { OmadaClient } from '../../src/omadaClient/index.js';
import { registerGetThreatCountTool } from '../../src/tools/getThreatCount.js';
import * as loggerModule from '../../src/utils/logger.js';

describe('tools/getThreatCount', () => {
    let mockServer: McpServer;
    let mockClient: OmadaClient;
    let toolHandler: (args: unknown, extra: { sessionId?: string }) => Promise<unknown>;

    beforeEach(() => {
        mockServer = {
            registerTool: vi.fn((name, schema, handler) => {
                toolHandler = handler;
            }),
        } as unknown as McpServer;

        mockClient = {
            getThreatSeverity: vi.fn(),
        } as unknown as OmadaClient;

        vi.spyOn(loggerModule.logger, 'info').mockImplementation(() => {
            // Mock implementation
        });
        vi.spyOn(loggerModule.logger, 'error').mockImplementation(() => {
            // Mock implementation
        });
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    describe('registerGetThreatCountTool', () => {
        it('should register the getThreatCount tool with correct schema', () => {
            registerGetThreatCountTool(mockServer, mockClient);
            expect(mockServer.registerTool).toHaveBeenCalledWith('getThreatCount', expect.any(Object), expect.any(Function));
        });

        it('describes the severity levels the controller returns', () => {
            registerGetThreatCountTool(mockServer, mockClient);
            const { description } = vi.mocked(mockServer.registerTool).mock.calls[0][1] as { description: string };
            expect(description).toContain('critical, major, moderate, minor, low');
            expect(description).not.toContain('high');
        });

        it('should execute successfully with startTime and endTime', async () => {
            const mockData = { critical: 2, major: 5, moderate: 10, minor: 1, low: 20 };
            (mockClient.getThreatSeverity as ReturnType<typeof vi.fn>).mockResolvedValue(mockData);
            registerGetThreatCountTool(mockServer, mockClient);
            const result = await toolHandler({ startTime: 1682000000, endTime: 1682086400 }, { sessionId: 'test-session' });
            expect(mockClient.getThreatSeverity).toHaveBeenCalledWith(1682000000, 1682086400, undefined);
            expect(result).toEqual({
                structuredContent: mockData,
                content: [{ type: 'text', text: JSON.stringify(mockData, null, 2) }],
            });
        });

        it('should handle errors', async () => {
            const error = new Error('API error');
            (mockClient.getThreatSeverity as ReturnType<typeof vi.fn>).mockRejectedValue(error);
            registerGetThreatCountTool(mockServer, mockClient);
            await expect(toolHandler({ startTime: 1682000000, endTime: 1682086400 }, { sessionId: 'test-session' })).rejects.toThrow('API error');
            expect(loggerModule.logger.error).toHaveBeenCalledWith('Tool failed', {
                tool: 'getThreatCount',
                sessionId: 'test-session',
                error: 'API error',
            });
        });
    });
});

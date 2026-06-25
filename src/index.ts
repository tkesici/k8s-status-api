/***
 * +-----------------------------------------------------+
 * |                  K8S STATUS API                     |
 * +-----------------------------------------------------+
 ***/
import express, { Request, Response, NextFunction } from 'express';
import * as k8s from '@kubernetes/client-node';
import configDotenv from 'dotenv';

configDotenv.config();

const app = express();

app.use(express.json());

const kc = new k8s.KubeConfig();

kc.loadFromDefault();

const k8sApi = kc.makeApiClient(k8s.AppsV1Api);

const authMiddleware = (req: Request, res: Response, next: NextFunction) => {
    const apiKey = req.headers['x-api-key'];
    if (!apiKey || apiKey !== process.env.APIKEY) {
        return res.status(401).json({ error: 'Unauthorized' });
    }
    next();
};

const allowedNamespaces = new Set(['messaging-core']);

app.get('/api/health/deployments', authMiddleware, async (req: Request, res: Response) => {
    try {
        const namespace = (req.query.namespace as string) || 'default';

        if (!allowedNamespaces.has(namespace)) {
            return res.status(403).json({ error: 'Forbidden' });
        }

        const response = await k8sApi.listNamespacedDeployment({ namespace });

        const deploymentStatuses = response.items.map(dep => {
            const replicas = dep.status?.replicas ?? 0;
            const readyReplicas = dep.status?.readyReplicas ?? 0;
            const isHealthy = Number.isInteger(replicas) && replicas === readyReplicas && replicas > 0;

            return {
                name: dep.metadata?.name,
                namespace: dep.metadata?.namespace,
                status: isHealthy ? 'HEALTHY' : 'UNHEALTHY',
                details: { replicas, readyReplicas, updatedReplicas: dep.status?.updatedReplicas || 0 }
            };
        });

        res.json({ success: true, data: deploymentStatuses });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => console.log(`Service is running on port ${PORT}`));
import {
  Injectable,
  ForbiddenException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';

@Injectable()
export class ProjectsService {
  constructor(private prisma: PrismaService) {}

  async create(userId: string, dto: CreateProjectDto) {
    const topic = dto.topic.trim();
    if (topic.length < 3)
      throw new BadRequestException(
        'Research topic must be at least 3 characters.',
      );
    if (dto.yearFrom && dto.yearTo && dto.yearFrom > dto.yearTo) {
      throw new BadRequestException(
        'Start year must be before or equal to end year.',
      );
    }
    return this.prisma.project.create({
      data: {
        userId,
        topic,
        author: dto.author,
        department: dto.department,
        university: dto.university,
        literatureCount: dto.literatureCount ?? 20,
        fetchLimit: dto.fetchLimit ?? 100, // ⬅️ NEW
        yearFrom: dto.yearFrom,
        yearTo: dto.yearTo,
      },
    });
  }

  async findAllForUser(userId: string) {
    return this.prisma.project.findMany({
      where: { userId, isDeleted: false },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(userId: string, id: string) {
    const project = await this.prisma.project.findUnique({ where: { id } });
    if (!project || project.isDeleted)
      throw new NotFoundException('Project not found');
    if (project.userId !== userId)
      throw new ForbiddenException('Not your project');
    return project;
  }

  async update(userId: string, id: string, dto: UpdateProjectDto) {
    const existing = await this.findOne(userId, id);
    const yearFrom = dto.yearFrom ?? existing.yearFrom;
    const yearTo = dto.yearTo ?? existing.yearTo;
    if (yearFrom && yearTo && yearFrom > yearTo) {
      throw new BadRequestException(
        'Start year must be before or equal to end year.',
      );
    }
    if (dto.topic !== undefined && !dto.topic.trim()) {
      throw new BadRequestException('Research topic cannot be empty.');
    }

    // Only include fields that are defined in dto — avoids overwriting with undefined
    return this.prisma.project.update({
      where: { id },
      data: {
        topic: dto.topic?.trim(),
        author: dto.author,
        department: dto.department,
        university: dto.university,
        literatureCount: dto.literatureCount,
        fetchLimit: dto.fetchLimit, // ⬅️ NEW
        yearFrom: dto.yearFrom,
        yearTo: dto.yearTo,
      },
    });
  }

  async archive(userId: string, id: string) {
    await this.findOne(userId, id);
    return this.prisma.project.update({
      where: { id },
      data: { status: 'ARCHIVED' },
    });
  }

  async unarchive(userId: string, id: string) {
    await this.findOne(userId, id);
    return this.prisma.project.update({
      where: { id },
      data: { status: 'DRAFT' },
    });
  }

  async softDelete(userId: string, id: string) {
    await this.findOne(userId, id);
    return this.prisma.project.update({
      where: { id },
      data: { isDeleted: true, deletedAt: new Date() },
    });
  }
}

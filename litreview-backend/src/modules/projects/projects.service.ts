import { Injectable, ForbiddenException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';

@Injectable()
export class ProjectsService {
  constructor(private prisma: PrismaService) {}

  async create(userId: string, dto: CreateProjectDto) {
    return this.prisma.project.create({
      data: {
        userId,
        topic: dto.topic,
        author: dto.author,
        department: dto.department,
        university: dto.university,
        literatureCount: dto.literatureCount ?? 20,
        fetchLimit: dto.fetchLimit ?? 100,     // ⬅️ NEW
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
    if (!project || project.isDeleted) throw new NotFoundException('Project not found');
    if (project.userId !== userId) throw new ForbiddenException('Not your project');
    return project;
  }

  async update(userId: string, id: string, dto: UpdateProjectDto) {
    await this.findOne(userId, id); // ownership + existence check

    // Only include fields that are defined in dto — avoids overwriting with undefined
    return this.prisma.project.update({
      where: { id },
      data: {
        topic: dto.topic,
        author: dto.author,
        department: dto.department,
        university: dto.university,
        literatureCount: dto.literatureCount,
        fetchLimit: dto.fetchLimit,           // ⬅️ NEW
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
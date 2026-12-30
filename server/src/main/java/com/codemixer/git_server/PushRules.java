package com.codemixer.git_server;

import org.eclipse.jgit.lib.ObjectId;
import org.eclipse.jgit.lib.Repository;
import org.eclipse.jgit.revwalk.RevCommit;
import org.eclipse.jgit.revwalk.RevObject;
import org.eclipse.jgit.transport.PreReceiveHook;
import org.eclipse.jgit.transport.ReceiveCommand;
import org.eclipse.jgit.transport.ReceivePack;
import org.eclipse.jgit.treewalk.TreeWalk;

import java.io.IOException;
import java.util.Collection;

// Turns down the few things a customer can't push, saying why.

public class PushRules implements PreReceiveHook
{
    @Override
    public void onPreReceive(ReceivePack receivePack, Collection<ReceiveCommand> commands)
    {
        for (ReceiveCommand command : commands)
        {
            if (command.getResult() == ReceiveCommand.Result.NOT_ATTEMPTED)
            {
                String problem = findProblem(receivePack, command);

                if (problem != null)
                {
                    command.setResult(ReceiveCommand.Result.REJECTED_OTHER_REASON, problem);
                }
            }
        }
    }

    private static String findProblem(ReceivePack receivePack, ReceiveCommand command)
    {
        String ref = command.getRefName();

        if (ref.equals(RepositoryStore.ORIGINAL_REF))
        {
            return "the original branch is where Code Mixer's updates arrive";
        }

        if (command.getType() == ReceiveCommand.Type.DELETE)
        {
            return ref.equals(RepositoryStore.MAIN_REF) ? "main can't be deleted" : null;
        }

        try
        {
            String secretFile = findSecretFile(receivePack, command.getNewId());

            return secretFile == null ? null : secretFile + " can hold passwords, so it can't be saved online";
        }
        catch (IOException ex)
        {
            return "this version couldn't be read";
        }
    }

    // Settings files called .env stay on the customer's computer.  An .env.example is fine.

    private static String findSecretFile(ReceivePack receivePack, ObjectId newId) throws IOException
    {
        RevObject object = receivePack.getRevWalk().peel(receivePack.getRevWalk().parseAny(newId));
        Repository repository = receivePack.getRepository();

        if (!(object instanceof RevCommit commit))
        {
            return null;
        }

        try (TreeWalk files = new TreeWalk(repository))
        {
            files.addTree(commit.getTree());
            files.setRecursive(true);

            while (files.next())
            {
                if (files.getNameString().equals(".env"))
                {
                    return files.getPathString();
                }
            }
        }

        return null;
    }
}
